import { getAccountByEmail, getJsonSetting } from '@/lib/db-runtime';
import { readWorkspaceSession } from '@/lib/session';
import { isEphemeralDatabaseBlocked } from '@/lib/runtime';

export function getWorkspaceAllowlist() {
  const configured = process.env.WORKSPACE_ALLOWED_EMAILS || process.env.WORKSPACE_OWNER_EMAIL || '';
  return configured.split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
}

export function isWorkspaceEmailAllowed(email) {
  const allowlist = getWorkspaceAllowlist();
  return Boolean(email && allowlist.includes(String(email).trim().toLowerCase()));
}

async function getTeamMembers(ownerKey) {
  const members = await getJsonSetting('team_members', [], ownerKey);
  return Array.isArray(members) ? members : [];
}

export async function checkWorkspaceAccess(request) {
  if (isEphemeralDatabaseBlocked()) return { allowed: false, status: 503, error: 'Database Production chưa sẵn sàng. Hãy migrate SQLite sang database managed trước khi mở workspace.' };
  const allowlist = getWorkspaceAllowlist();
  const platformEmail = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const session = platformEmail ? null : readWorkspaceSession(request);
  const email = platformEmail || session?.email;

  // Registered users own an isolated workspace keyed by their email.
  if (email) {
    const account = await getAccountByEmail(email);
    if (account) {
      if (account.status !== 'active') return { allowed: false, status: 403, error: 'Tài khoản này hiện không thể truy cập workspace.' };
      if (session && !session.issuedAt) return { allowed: false, status: 401, error: 'Phiên đăng nhập cũ đã hết hiệu lực. Hãy đăng nhập lại.' };
      const credentialChangedAt = Date.parse(String(account.updated_at || ''));
      if (session?.issuedAt && Number.isFinite(credentialChangedAt) && credentialChangedAt > session.issuedAt) {
        return { allowed: false, status: 401, error: 'Phiên đăng nhập đã hết hiệu lực sau khi tài khoản được cập nhật. Hãy đăng nhập lại.' };
      }
      return { allowed: true, email: account.email, role: 'owner', accountRole: account.role === 'admin' ? 'admin' : 'user' };
    }
  }

  // Local development remains single-user when no allowlist is configured.
  if (allowlist.length === 0) {
    if (process.env.NODE_ENV === 'production') return { allowed: false, status: 503, error: 'Workspace chưa được cấu hình danh sách email được phép.' };
    return { allowed: true, email: null, role: 'owner', accountRole: 'admin' };
  }

  if (!email) return { allowed: false, status: 401, error: 'Cần đăng nhập workspace để thực hiện thao tác này.' };
  if (!allowlist.includes(email)) return { allowed: false, status: 403, error: 'Tài khoản này chưa được cấp quyền sử dụng workspace.' };

  const member = (await getTeamMembers(email)).find(item => item.email?.toLowerCase() === email);
  const role = member?.role || (email === process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() ? 'owner' : 'editor');
  return { allowed: true, email, role, accountRole: email === process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() ? 'admin' : 'user' };
}

export async function checkWorkspaceRole(request, roles = []) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return access;
  if (roles.length && !roles.includes(access.role)) {
    return { allowed: false, status: 403, error: 'Vai trò hiện tại không có quyền thực hiện thao tác này.' };
  }
  return access;
}

export async function getWorkspaceIdentity(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return access;
  const ownerKey = access.email
    || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase()
    || 'local-owner';
  return { ...access, ownerKey };
}
