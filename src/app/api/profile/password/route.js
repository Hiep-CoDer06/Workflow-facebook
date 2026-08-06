import { NextResponse } from 'next/server';
import { addAuditLog, getAccountByEmail, resetAccountPassword } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';
import { hashPassword, passwordError, verifyPassword } from '@/lib/passwords';
import { checkRateLimit } from '@/lib/rateLimit';

export async function PATCH(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const rate = checkRateLimit(`profile-password:${access.email}`, { limit: 5, windowMs: 15 * 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: `Thử lại sau ${rate.retryAfter} giây.` }, { status: 429 });
  try {
    const body = await request.json().catch(() => ({}));
    const account = await getAccountByEmail(access.email);
    if (!account || !await verifyPassword(body.currentPassword, account.password_hash)) return NextResponse.json({ error: 'Mật khẩu hiện tại không chính xác.' }, { status: 400 });
    const validation = passwordError(body.newPassword);
    if (validation) return NextResponse.json({ error: validation }, { status: 400 });
    await resetAccountPassword(account.id, await hashPassword(body.newPassword));
    await addAuditLog({ action: 'password_changed', entity: 'account', entityId: account.id, actorEmail: access.email, ownerKey: access.ownerKey, details: {} });
    return NextResponse.json({ message: 'Mật khẩu đã được cập nhật. Hãy đăng nhập lại trên các thiết bị khác.' });
  } catch {
    return NextResponse.json({ error: 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.' }, { status: 500 });
  }
}
