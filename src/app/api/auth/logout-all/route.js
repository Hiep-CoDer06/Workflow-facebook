import { NextResponse } from 'next/server';
import { getAccountByEmail, updateAccountStatus } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';
import { getWorkspaceSessionCookieOptions, WORKSPACE_SESSION_COOKIE } from '@/lib/session';

export async function POST(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const account = access.email ? await getAccountByEmail(access.email) : null;
    // Updating updated_at makes every older signed session fail the session freshness check.
    if (account) await updateAccountStatus(account.id, account.status);
    const response = NextResponse.json({ authenticated: false, message: 'Đã đăng xuất khỏi tất cả thiết bị.' });
    response.cookies.set(WORKSPACE_SESSION_COOKIE, '', { ...getWorkspaceSessionCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    return NextResponse.json({ error: 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.' }, { status: 500 });
  }
}
