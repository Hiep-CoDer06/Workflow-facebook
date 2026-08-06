import { NextResponse } from 'next/server';
import { getAccountByEmail } from '@/lib/db-runtime';
import { checkWorkspaceAccess, getWorkspaceAllowlist, isWorkspaceEmailAllowed } from '@/lib/identity';
import { verifyPassword } from '@/lib/passwords';
import { checkRateLimit } from '@/lib/rateLimit';
import { createWorkspaceSession, getWorkspaceSessionCookieOptions, isAccessKeyValid, WORKSPACE_SESSION_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

function clientKey(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

function sessionResponse(account) {
  const response = NextResponse.json({ authenticated: true, email: account.email, role: account.role || 'owner' });
  response.cookies.set(WORKSPACE_SESSION_COOKIE, createWorkspaceSession(account.email), getWorkspaceSessionCookieOptions());
  return response;
}

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ authenticated: false, error: access.error }, { status: access.status });
  return NextResponse.json({ authenticated: true, email: access.email, role: access.role });
}

export async function POST(request) {
  const rate = checkRateLimit(`auth-login:${clientKey(request)}`, { limit: 8, windowMs: 15 * 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: `Thử lại sau ${rate.retryAfter} giây.` }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });

  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Email không hợp lệ.' }, { status: 400 });

    if (body.password) {
      const account = await getAccountByEmail(email);
      const valid = account?.status === 'active' && await verifyPassword(body.password, account.password_hash);
      if (!valid) return NextResponse.json({ error: 'Email hoặc mật khẩu không đúng.' }, { status: 401 });
      return sessionResponse(account);
    }

    // Compatibility path for the original private-beta access flow.
    if (!process.env.WORKSPACE_ACCESS_KEY) return NextResponse.json({ error: 'Hãy đăng nhập bằng mật khẩu hoặc tạo tài khoản mới.' }, { status: 400 });
    if (!isAccessKeyValid(body.accessKey)) return NextResponse.json({ error: 'Mã truy cập không hợp lệ.' }, { status: 401 });
    if (!getWorkspaceAllowlist().length || !isWorkspaceEmailAllowed(email)) return NextResponse.json({ error: 'Email chưa được mời vào Beta.' }, { status: 403 });
    return sessionResponse({ email, role: email === process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() ? 'owner' : 'editor' });
  } catch (error) {
    console.error('POST /api/auth/session failed:', error);
    return NextResponse.json({ error: 'Không thể đăng nhập. Hãy thử lại.' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(WORKSPACE_SESSION_COOKIE, '', { ...getWorkspaceSessionCookieOptions(), maxAge: 0 });
  return response;
}
