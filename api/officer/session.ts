import {
  buildClearOfficerCookie,
  buildOfficerSessionCookie,
  getOfficerSessionFromRequest,
  isCustomOfficerPasscodeConfigured,
  isRequestSecure,
  parseRequestBody,
  signOfficerToken,
  verifyOfficerPasscode,
} from '../../server/auth.js';

interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: {
    passcode?: unknown;
    actor?: unknown;
    badgeId?: unknown;
  };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method === 'GET') {
    const session = getOfficerSessionFromRequest(req);
    res.status(200).json({
      authenticated: Boolean(session),
      actor: session?.actor ?? null,
      badgeId: session?.badgeId ?? null,
      customPasscodeConfigured: isCustomOfficerPasscodeConfigured(),
    });
    return;
  }

  if (req.method === 'POST') {
    const body = parseRequestBody<VercelReq['body']>(req.body);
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
    res.status(200).json({
      authenticated: true,
      actor,
      badgeId: badgeId ?? null,
      customPasscodeConfigured: isCustomOfficerPasscodeConfigured(),
      token,
    });
    return;
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', buildClearOfficerCookie(isRequestSecure(req)));
    res.status(200).json({
      authenticated: false,
      actor: null,
      badgeId: null,
      customPasscodeConfigured: isCustomOfficerPasscodeConfigured(),
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
