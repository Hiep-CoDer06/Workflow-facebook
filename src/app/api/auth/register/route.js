import { NextResponse } from 'next/server';
import { createAccount, getAccountByEmail } from '@/lib/db-runtime';
import { hashPassword, passwordError } from '@/lib/passwords';
import { checkRateLimit } from '@/lib/rateLimit';
import { createWorkspaceSession, getWorkspaceSessionCookieOptions, WORKSPACE_SESSION_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

function clientKey(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

export async function POST(request) {
  const rate = checkRateLimit(`auth-register:${clientKey(request)}`, { limit: 5, windowMs: 60 * 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: `Bạn đã tạo quá nhiều tài khoản. Thử lại sau ${rate.retryAfter} giây.` }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });

  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    const displayName = String(body.displayName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Email không hợp lệ.' }, { status: 400 });
    if (!displayName || displayName.length < 2) return NextResponse.json({ error: 'Nhập tên hiển thị có ít nhất 2 ký tự.' }, { status: 400 });
    if (body.acceptTerms !== true) return NextResponse.json({ error: 'Bạn cần đồng ý Điều khoản sử dụng và Chính sách bảo mật.' }, { status: 400 });
    const passwordValidation = passwordError(body.password);
    if (passwordValidation) return NextResponse.json({ error: passwordValidation }, { status: 400 });
    if (await getAccountByEmail(email)) return NextResponse.json({ error: 'Email này đã có tài khoản. Hãy đăng nhập.' }, { status: 409 });

    const account = await createAccount({ email, displayName, passwordHash: await hashPassword(body.password), role: 'user' });
    const response = NextResponse.json({ authenticated: true, email: account.email, role: account.role }, { status: 201 });
    response.cookies.set(WORKSPACE_SESSION_COOKIE, createWorkspaceSession(account.email), getWorkspaceSessionCookieOptions());
    return response;
  } catch (error) {
    console.error('POST /api/auth/register failed:', error);
    return NextResponse.json({ error: 'Không thể tạo tài khoản. Hãy thử lại.' }, { status: 500 });
  }
}
