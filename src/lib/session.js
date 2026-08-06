import crypto from 'crypto';

export const WORKSPACE_SESSION_COOKIE = 'wanghie_workspace_session';
const SESSION_TTL_SECONDS = Math.min(30 * 24 * 60 * 60, Math.max(60 * 60, Number(process.env.WORKSPACE_SESSION_TTL_SECONDS) || 7 * 24 * 60 * 60));

function getSessionSecret() {
  const secret = process.env.AUTH_SECRET || process.env.CONNECTION_ENCRYPTION_KEY;
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('Thiếu AUTH_SECRET trong môi trường production.');
  return secret || 'wanghie-development-session-secret';
}

function sign(payload) {
  return crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

export function createWorkspaceSession(email) {
  const payload = Buffer.from(JSON.stringify({
    email: String(email).trim().toLowerCase(),
    issuedAt: Date.now(),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readWorkspaceSession(request) {
  const token = request.cookies.get(WORKSPACE_SESSION_COOKIE)?.value;
  if (!token) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!session.email || !session.exp || session.exp <= Math.floor(Date.now() / 1000)) return null;
    return { email: session.email, issuedAt: Number(session.issuedAt) || 0 };
  } catch {
    return null;
  }
}

export function isAccessKeyValid(value) {
  const expected = process.env.WORKSPACE_ACCESS_KEY;
  if (!expected || !value) return false;
  const left = Buffer.from(String(value));
  const right = Buffer.from(String(expected));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function getWorkspaceSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_SECONDS,
    path: '/',
  };
}
