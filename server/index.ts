import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildClearOfficerCookie,
  buildOfficerSessionCookie,
  getOfficerSessionFromRequest,
  isCustomOfficerPasscodeConfigured,
  isRequestSecure,
  signOfficerToken,
  verifyOfficerPasscode,
} from './auth.js';
import { getConfiguredGeminiModel, triageReportWithGemini } from './gemini.js';
import { ingestNormalizedChannelReport } from './channelIntake.js';
import {
  getPersistenceInfo,
  loadSharedState,
  resetSharedState,
  saveSharedState,
} from './store.js';
import type {
  Coordinates,
  PersistedFloodState,
  ReportChannel,
  TriageRequestPayload,
} from '../src/types/flood.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '4mb' }));

function parseValidCoords(raw: unknown): Coordinates | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { lat?: unknown; lng?: unknown };
  if (
    typeof obj.lat === 'number' &&
    typeof obj.lng === 'number' &&
    Number.isFinite(obj.lat) &&
    Number.isFinite(obj.lng) &&
    obj.lat >= -90 &&
    obj.lat <= 90 &&
    obj.lng >= -180 &&
    obj.lng <= 180
  ) {
    return { lat: obj.lat, lng: obj.lng };
  }
  return undefined;
}

function parseOptionalCount(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const rounded = Math.round(raw);
  return rounded >= 0 ? Math.min(500, rounded) : undefined;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    model: getConfiguredGeminiModel(),
    persistence: getPersistenceInfo(),
    officerAuthConfigured: isCustomOfficerPasscodeConfigured(),
  });
});

app.get('/api/officer/session', (req, res) => {
  const session = getOfficerSessionFromRequest(req);
  res.json({
    authenticated: Boolean(session),
    actor: session?.actor ?? null,
    badgeId: session?.badgeId ?? null,
    customPasscodeConfigured: isCustomOfficerPasscodeConfigured(),
  });
});

app.post('/api/officer/session', (req, res) => {
  const body = req.body as {
    passcode?: unknown;
    actor?: unknown;
    badgeId?: unknown;
  };
  const passcode = typeof body?.passcode === 'string' ? body.passcode : '';
  const actor = typeof body?.actor === 'string' ? body.actor.trim() : '';
  const badgeId = typeof body?.badgeId === 'string' ? body.badgeId.trim() : undefined;

  if (actor.length < 2) {
    res.status(400).json({ error: 'Enter your Officer Name or Duty Desk ID (min 2 chars).' });
    return;
  }

  if (!verifyOfficerPasscode(passcode)) {
    res.status(401).json({ error: 'Invalid Officer Access Code.' });
    return;
  }

  const token = signOfficerToken({ actor, badgeId });
  res.setHeader('Set-Cookie', buildOfficerSessionCookie(token, isRequestSecure(req)));
  res.json({
    authenticated: true,
    actor,
    badgeId: badgeId ?? null,
    customPasscodeConfigured: isCustomOfficerPasscodeConfigured(),
    token,
  });
});

app.delete('/api/officer/session', (req, res) => {
  res.setHeader('Set-Cookie', buildClearOfficerCookie(isRequestSecure(req)));
  res.json({
    authenticated: false,
    actor: null,
    badgeId: null,
    customPasscodeConfigured: isCustomOfficerPasscodeConfigured(),
  });
});

app.get('/api/state', async (req, res) => {
  const session = getOfficerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Officer authentication required.' });
    return;
  }

  try {
    const data = await loadSharedState();
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load shared state';
    res.status(500).json({ error: message });
  }
});

app.post('/api/state', async (req, res) => {
  const session = getOfficerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Officer authentication required.' });
    return;
  }

  try {
    const body = req.body as { state?: PersistedFloodState };
    if (!body?.state || typeof body.state !== 'object') {
      res.status(400).json({ error: 'Valid state payload is required.' });
      return;
    }
    const saved = await saveSharedState(body.state);
    res.json(saved);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to persist state';
    res.status(500).json({ error: message });
  }
});

app.post('/api/reset', async (req, res) => {
  const session = getOfficerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Officer authentication required.' });
    return;
  }

  try {
    const reset = await resetSharedState();
    res.json(reset);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reset shared state';
    res.status(500).json({ error: message });
  }
});

// Public emergency submission route — no login required; strips internal/PII data from public response
app.post('/api/citizen-reports', async (req, res) => {
  try {
    const body = req.body as {
      channel?: ReportChannel;
      text?: unknown;
      locationHint?: unknown;
      peopleAffected?: unknown;
      specialAssistanceCount?: unknown;
      contactInfo?: unknown;
      submittedCoords?: unknown;
      evidenceImage?: unknown;
      evidenceCaption?: unknown;
      resolvedUnverifiedId?: unknown;
      simulateAiFailure?: unknown;
    };

    if (!body?.text || typeof body.text !== 'string' || !body.text.trim()) {
      res.status(400).json({ error: 'Emergency description is required.' });
      return;
    }

    const result = await ingestNormalizedChannelReport({
      channel: body.channel ?? 'Citizen Web Portal',
      text: body.text.trim(),
      locationHint: typeof body.locationHint === 'string' ? body.locationHint.trim() : undefined,
      peopleAffected: parseOptionalCount(body.peopleAffected),
      specialAssistanceCount: parseOptionalCount(body.specialAssistanceCount),
      contactInfo: typeof body.contactInfo === 'string' ? body.contactInfo.trim() : undefined,
      submittedCoords: parseValidCoords(body.submittedCoords),
      evidenceImage: typeof body.evidenceImage === 'string' ? body.evidenceImage : undefined,
      evidenceCaption:
        typeof body.evidenceCaption === 'string' ? body.evidenceCaption : undefined,
      resolvedUnverifiedId:
        typeof body.resolvedUnverifiedId === 'string' ? body.resolvedUnverifiedId : undefined,
      simulateAiFailure: Boolean(body.simulateAiFailure),
    });

    const officerSession = getOfficerSessionFromRequest(req);
    if (officerSession) {
      res.json(result);
      return;
    }

    res.json({
      receipt: result.receipt,
      persistence: result.persistence,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to submit and save report';
    res.status(500).json({ error: message });
  }
});

app.post('/api/triage', async (req, res) => {
  const session = getOfficerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Officer authentication required.' });
    return;
  }

  try {
    const body = req.body as Partial<TriageRequestPayload>;
    if (!body?.text || typeof body.text !== 'string' || !body.text.trim()) {
      res.status(400).json({ error: 'Report text is required.' });
      return;
    }

    const payload: TriageRequestPayload = {
      channel: body.channel ?? 'Citizen Web Portal',
      text: body.text.trim(),
      reporterLabel: body.reporterLabel,
      locationHint: typeof body.locationHint === 'string' ? body.locationHint.trim() : undefined,
      submittedCoords: parseValidCoords(body.submittedCoords),
      peopleAffected: parseOptionalCount(body.peopleAffected),
      specialAssistanceCount: parseOptionalCount(body.specialAssistanceCount),
      hasEvidenceImage: Boolean(body.hasEvidenceImage),
      existingClusters: Array.isArray(body.existingClusters) ? body.existingClusters : [],
    };

    const result = await triageReportWithGemini(payload);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ error: message });
  }
});

app.get('/sitemap.xml', (req, res) => {
  const configuredSiteUrl = process.env.SITE_URL?.trim().replace(/\/+$/, '');
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const baseUrl = configuredSiteUrl || (host ? `${proto}://${host}` : '');
  const loc = (p: string) => (baseUrl ? `${baseUrl}${p}` : p);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${loc('/')}</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${loc('/report')}</loc>
    <changefreq>always</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.send(xml);
});

// Serve built Vite static bundle in production when running `npm start`
if (process.env.NODE_ENV === 'production') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(__dirname, '../dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[Flood Night API] listening on http://localhost:${PORT}`);
});
