import { getOfficerSessionFromRequest, parseRequestBody } from '../server/auth.js';
import { ingestNormalizedChannelReport } from '../server/channelIntake.js';
import type { Coordinates, ReportChannel } from '../src/types/flood.js';

interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: {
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

function parseCount(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const rounded = Math.round(raw);
  return rounded >= 0 ? Math.min(500, rounded) : undefined;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = parseRequestBody<VercelReq['body']>(req.body);
  if (!body?.text || typeof body.text !== 'string' || !body.text.trim()) {
    res.status(400).json({ error: 'Emergency description is required.' });
    return;
  }

  try {
    const result = await ingestNormalizedChannelReport({
      channel: body.channel ?? 'Citizen Web Portal',
      text: body.text.trim(),
      locationHint: typeof body.locationHint === 'string' ? body.locationHint.trim() : undefined,
      peopleAffected: parseCount(body.peopleAffected),
      specialAssistanceCount: parseCount(body.specialAssistanceCount),
      contactInfo: typeof body.contactInfo === 'string' ? body.contactInfo.trim() : undefined,
      submittedCoords: parseCoords(body.submittedCoords),
      evidenceImage: typeof body.evidenceImage === 'string' ? body.evidenceImage : undefined,
      evidenceCaption:
        typeof body.evidenceCaption === 'string' ? body.evidenceCaption : undefined,
      resolvedUnverifiedId:
        typeof body.resolvedUnverifiedId === 'string' ? body.resolvedUnverifiedId : undefined,
      simulateAiFailure: Boolean(body.simulateAiFailure),
    });

    const officerSession = getOfficerSessionFromRequest(req);
    if (officerSession) {
      res.status(200).json(result);
      return;
    }

    res.status(200).json({
      receipt: result.receipt,
      persistence: result.persistence,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to submit and save report';
    res.status(500).json({ error: message });
  }
}
