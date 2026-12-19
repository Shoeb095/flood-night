import { triageReportWithGemini } from '../server/gemini.js';
import type { TriageRequestPayload } from '../src/types/flood.js';

interface VercelReq {
  method?: string;
  body?: Partial<TriageRequestPayload>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = req.body;
  if (!body?.text || typeof body.text !== 'string' || !body.text.trim()) {
    res.status(400).json({ error: 'Report text is required.' });
    return;
  }

  const validCoords =
    body.submittedCoords &&
    typeof body.submittedCoords.lat === 'number' &&
    typeof body.submittedCoords.lng === 'number' &&
    Number.isFinite(body.submittedCoords.lat) &&
    Number.isFinite(body.submittedCoords.lng)
      ? { lat: body.submittedCoords.lat, lng: body.submittedCoords.lng }
      : undefined;

  try {
    const result = await triageReportWithGemini({
      channel: body.channel ?? 'WhatsApp',
      text: body.text.trim(),
      reporterLabel: body.reporterLabel,
      locationHint: typeof body.locationHint === 'string' ? body.locationHint.trim() : undefined,
      submittedCoords: validCoords,
      hasEvidenceImage: Boolean(body.hasEvidenceImage),
      existingClusters: Array.isArray(body.existingClusters) ? body.existingClusters : [],
    });
    res.status(200).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ error: message });
  }
}
