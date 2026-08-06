import { NextResponse } from 'next/server';
import { addAuditLog, getAccountSummaryById, getAccounts, getAdminAccountCount, resetAccountPassword, updateAccountRole, updateAccountStatus } from '@/lib/db-runtime';
import { checkPlatformAdmin } from '@/lib/admin-access';
import { hashPassword, passwordError } from '@/lib/passwords';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

function adminRateKey(request, access) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  return `platform-account-admin:${access.email || ip}`;
}

function validAccountId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function requirePlatformAdmin(request) {
  const access = await checkPlatformAdmin(request);
  if (!access.allowed) return { access, response: NextResponse.json({ error: access.error }, { status: access.status }) };
  return { access, response: null };
}

export async function GET(request) {
  const { access, response } = await requirePlatformAdmin(request);
  if (response) return response;

  try {
    const accounts = await getAccounts(200);
    // Account rows deliberately exclude password_hash. Passwords are one-way hashes
    // and neither admins nor the API can recover or display the original password.
    return NextResponse.json({ accounts, currentEmail: access.email });
  } catch (error) {
    console.error('GET /api/admin/accounts failed:', error);
    return NextResponse.json({ error: 'Không thể tải danh sách tài khoản.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  const { access, response } = await requirePlatformAdmin(request);
  if (response) return response;

  const rate = checkRateLimit(adminRateKey(request, access), { limit: 12, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: `Thử lại sau ${rate.retryAfter} giây.` }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });

  try {
    const body = await request.json().catch(() => ({}));
    const id = validAccountId(body.id);
    if (!id) return NextResponse.json({ error: 'ID tài khoản không hợp lệ.' }, { status: 400 });

    const account = await getAccountSummaryById(id);
    if (!account) return NextResponse.json({ error: 'Không tìm thấy tài khoản.' }, { status: 404 });

    let updated;
    if (body.action === 'status') {
      const status = body.status;
      if (!['active', 'disabled'].includes(status)) return NextResponse.json({ error: 'Trạng thái không hợp lệ.' }, { status: 400 });
      if (account.email === access.email && status === 'disabled') return NextResponse.json({ error: 'Không thể tự khóa tài khoản Platform Admin đang đăng nhập.' }, { status: 400 });
      updated = await updateAccountStatus(id, status);
      await addAuditLog({
        action: status === 'disabled' ? 'account_disabled' : 'account_enabled',
        entity: 'platform_account',
        entityId: id,
        actorEmail: access.email,
        ownerKey: access.email,
        details: { targetEmail: account.email },
      });
    } else if (body.action === 'role') {
      const role = body.role;
      if (!['user', 'admin'].includes(role)) return NextResponse.json({ error: 'Vai trò không hợp lệ.' }, { status: 400 });
      if (account.role === 'admin' && role !== 'admin') {
        const adminCount = await getAdminAccountCount();
        if (adminCount <= 1) return NextResponse.json({ error: 'Không thể hạ quyền Admin cuối cùng của hệ thống.' }, { status: 400 });
      }
      if (account.email === access.email && role !== 'admin') return NextResponse.json({ error: 'Không thể tự hạ quyền Platform Admin đang đăng nhập.' }, { status: 400 });
      updated = await updateAccountRole(id, role);
      await addAuditLog({ action: 'account_role_changed', entity: 'platform_account', entityId: id, actorEmail: access.email, ownerKey: access.email, details: { targetEmail: account.email, role } });
    } else if (body.action === 'reset_password') {
      const validation = passwordError(body.password);
      if (validation) return NextResponse.json({ error: validation }, { status: 400 });
      updated = await resetAccountPassword(id, await hashPassword(body.password));
      await addAuditLog({
        action: 'account_password_reset',
        entity: 'platform_account',
        entityId: id,
        actorEmail: access.email,
        ownerKey: access.email,
        details: { targetEmail: account.email },
      });
    } else {
      return NextResponse.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
    }

    return NextResponse.json({ account: updated });
  } catch (error) {
    console.error('PATCH /api/admin/accounts failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể cập nhật tài khoản.') }, { status: 500 });
  }
}
