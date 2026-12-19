import { getOfficerSessionFromRequest } from '../server/auth.js';
import { resetSharedState } from '../server/store.js';

interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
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

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const reset = await resetSharedState();
    res.status(200).json(reset);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reset state';
    res.status(500).json({ error: message });
  }
}
