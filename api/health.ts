import { isCustomOfficerPasscodeConfigured } from '../server/auth.js';
import { getConfiguredGeminiModel } from '../server/gemini.js';
import { getPersistenceInfo } from '../server/store.js';

interface VercelReq {
  method?: string;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.status(200).json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    model: getConfiguredGeminiModel(),
    persistence: getPersistenceInfo(),
    officerAuthConfigured: isCustomOfficerPasscodeConfigured(),
  });
}
