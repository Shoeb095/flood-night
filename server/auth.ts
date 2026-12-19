import crypto from 'node:crypto';

const COOKIE_NAME = 'flood_night_officer';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8-hour shift session

export interface OfficerSessionPayload {
  actor: string;
  badgeId?: string;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.OFFICER_SESSION_SECRET?.trim() ||
    process.env.OFFICER_ACCESS_CODE?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    'flood-night-local-dev-ephemeral-signing-key'
  );
}

export function isCustomOfficerPasscodeConfigured(): boolean {
  return Boolean(process.env.OFFICER_ACCESS_CODE?.trim());
}

export function getExpectedOfficerPasscode(): string {
  return process.env.OFFICER_ACCESS_CODE?.trim() || 'FLOOD-OPS-2026';
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Burn comparable work before returning false
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyOfficerPasscode(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  return safeEqual(trimmed, getExpectedOfficerPasscode());
}

export function signOfficerToken(payload: Omit<OfficerSessionPayload, 'exp'>): string {
  const fullPayload: OfficerSessionPayload = {
    actor: payload.actor.trim().slice(0, 80) || 'Control Room Duty Officer',
    badgeId: payload.badgeId?.trim().slice(0, 32) || undefined,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const hmac = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${hmac}`;
}

export function verifyOfficerToken(token: string | undefined | null): OfficerSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as OfficerSessionPayload;
    if (!parsed || typeof parsed.actor !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const foundKey = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!foundKey) return undefined;
  const raw = headers[foundKey];
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function getOfficerSessionFromRequest(req: {
  headers?: Record<string, string | string[] | undefined>;
}): OfficerSessionPayload | null {
  const authHeader = getHeaderValue(req.headers, 'authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = verifyOfficerToken(authHeader.slice(7).trim());
    if (bearer) return bearer;
  }

  const tokenHeader = getHeaderValue(req.headers, 'x-officer-token');
  if (tokenHeader) {
    const fromHeader = verifyOfficerToken(tokenHeader.trim());
    if (fromHeader) return fromHeader;
  }

  const cookies = parseCookies(getHeaderValue(req.headers, 'cookie'));
  return verifyOfficerToken(cookies[COOKIE_NAME]);
}

export function buildOfficerSessionCookie(token: string, isSecureRequest: boolean): string {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearOfficerCookie(isSecureRequest: boolean): string {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecureRequest) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function isRequestSecure(req: {
  headers?: Record<string, string | string[] | undefined>;
}): boolean {
  const proto = getHeaderValue(req.headers, 'x-forwarded-proto');
  return Boolean(process.env.VERCEL || proto === 'https');
}

export function parseRequestBody<T>(raw: unknown): T | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  if (typeof raw === 'object') {
    return raw as T;
  }
  return undefined;
}
