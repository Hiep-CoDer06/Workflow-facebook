import { NextResponse } from 'next/server';
import { getFacebookCredentials, getFacebookStatus } from '@/lib/facebook';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || 'local-owner';
  const credentials = await getFacebookCredentials(ownerKey);
  const scopes = (process.env.FB_OAUTH_SCOPES || 'pages_show_list,pages_read_engagement,pages_manage_posts').split(',').map(item => item.trim()).filter(Boolean);
  return NextResponse.json({
    status: await getFacebookStatus(ownerKey),
    appConfigured: Boolean(process.env.FB_APP_ID && process.env.FB_APP_SECRET),
    redirectUri: process.env.FB_REDIRECT_URI || 'http://localhost:3000/api/facebook/oauth/callback',
    pageTokenConfigured: Boolean(credentials?.token),
    pageIdConfigured: Boolean(credentials?.pageId),
    requestedScopes: scopes,
    inboxPermissionConfigured: Boolean(process.env.FB_INBOX_ACCESS_TOKEN),
    notes: ['Token được giữ ở server.', 'read_insights không được yêu cầu trong OAuth đăng nhập ban đầu.', 'Inbox live cần quyền pages_messaging.'],
  });
}
