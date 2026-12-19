import { getOfficerSessionFromRequest, parseRequestBody } from '../server/auth.js';
import { loadSharedState, saveSharedState } from '../server/store.js';
import type { PersistedFloodState } from '../src/types/flood.js';

interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: { state?: PersistedFloodState };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const session = getOfficerSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Officer authentication required.' });
    return;
  }

  try {
    if (req.method === 'GET') {
      const data = await loadSharedState();
      res.status(200).json(data);
      return;
    }

    if (req.method === 'POST') {
      const body = parseRequestBody<VercelReq['body']>(req.body);
      if (!body?.state || typeof body.state !== 'object') {
        res.status(400).json({ error: 'Valid state payload is required.' });
        return;
      }
      const saved = await saveSharedState(body.state);
      res.status(200).json(saved);
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'State persistence error';
    res.status(500).json({ error: message });
  }
}
