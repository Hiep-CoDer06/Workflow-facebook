import { checkWorkspaceAccess } from '@/lib/identity';

function configuredPlatformAdminEmail() {
  return String(process.env.WORKSPACE_OWNER_EMAIL || '').trim().toLowerCase();
}

// A workspace owner manages their own workspace. A platform admin is the one
// configured owner allowed to manage every registered account on the platform.
export async function checkPlatformAdmin(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return access;

  const platformAdminEmail = configuredPlatformAdminEmail();
  if (!platformAdminEmail) {
    return { allowed: false, status: 503, error: 'Chưa cấu hình WORKSPACE_OWNER_EMAIL cho Platform Admin.' };
  }
  if (access.accountRole !== 'admin' && access.email !== platformAdminEmail) {
    return { allowed: false, status: 403, error: 'Chỉ Platform Admin mới có quyền quản lý tài khoản.' };
  }
  return { ...access, platformAdminEmail };
}
