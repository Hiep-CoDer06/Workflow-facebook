import { NextResponse } from 'next/server';
import { addAuditLog, getAccountByEmail, updateAccountProfile } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const account = access.email ? await getAccountByEmail(access.email) : null;
  if (!account) return NextResponse.json({ error: 'Không tìm thấy hồ sơ.' }, { status: 404 });
  const { password_hash: _passwordHash, ...profile } = account;
  return NextResponse.json({ profile });
}

export async function PATCH(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const displayName = String(body.displayName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (displayName.length < 2) return NextResponse.json({ error: 'Tên hiển thị cần ít nhất 2 ký tự.' }, { status: 400 });
    const account = await getAccountByEmail(access.email);
    if (!account) return NextResponse.json({ error: 'Không tìm thấy hồ sơ.' }, { status: 404 });
    const profile = await updateAccountProfile(account.id, displayName);
    await addAuditLog({ action: 'profile_updated', entity: 'account', entityId: account.id, actorEmail: access.email, ownerKey: access.ownerKey, details: { fields: ['displayName'] } });
    return NextResponse.json({ profile });
  } catch {
    return NextResponse.json({ error: 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.' }, { status: 500 });
  }
}
