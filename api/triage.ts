import { getOfficerSessionFromRequest, parseRequestBody } from '../server/auth.js';
import { triageReportWithGemini } from '../server/gemini.js';
import type { Coordinates, TriageRequestPayload } from '../src/types/flood.js';

interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: Partial<TriageRequestPayload>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

function parseCoords(raw: unknown): Coordinates | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { lat?: unknown; lng?: unknown };
  if (
    typeof obj.lat === 'number' &&
    typeof obj.lng === 'number' &&
    Number.isFinite(obj.lat) &&
    Number.isFinite(obj.lng)
  ) {
    return { lat: obj.lat, lng: obj.lng };
  }
  return undefined;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const session = getOfficerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Officer authentication required.' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = parseRequestBody<VercelReq['body']>(req.body);
  if (!body?.text || typeof body.text !== 'string' || !body.text.trim()) {
    res.status(400).json({ error: 'Report text is required.' });
    return;
  }

  try {
    const result = await triageReportWithGemini({
      channel: body.channel ?? 'Citizen Web Portal',
      text: body.text.trim(),
      reporterLabel: body.reporterLabel,
      locationHint: typeof body.locationHint === 'string' ? body.locationHint.trim() : undefined,
      submittedCoords: parseCoords(body.submittedCoords),
      peopleAffected:
        typeof body.peopleAffected === 'number' && Number.isFinite(body.peopleAffected)
          ? Math.max(0, Math.round(body.peopleAffected))
          : undefined,
      specialAssistanceCount:
        typeof body.specialAssistanceCount === 'number' &&
        Number.isFinite(body.specialAssistanceCount)
          ? Math.max(0, Math.round(body.specialAssistanceCount))
          : undefined,
      hasEvidenceImage: Boolean(body.hasEvidenceImage),
      existingClusters: Array.isArray(body.existingClusters) ? body.existingClusters : [],
    });
    res.status(200).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ error: message });
  }
}
