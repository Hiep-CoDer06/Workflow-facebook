import { NextResponse } from 'next/server';
import { createOAuthState } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';

const GRAPH_VERSION = 'v19.0';
const DEFAULT_SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];

// OAuth state must be generated for every request, never from a static build.
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const appId = process.env.FB_APP_ID;
  const redirectUri = process.env.FB_REDIRECT_URI || 'http://localhost:3000/api/facebook/oauth/callback';
  if (!appId || !process.env.FB_APP_SECRET) {
    return NextResponse.json({ error: 'Thiếu FB_APP_ID hoặc FB_APP_SECRET' }, { status: 500 });
  }

  const state = crypto.randomUUID();
  await createOAuthState({ state, provider: 'facebook', ownerKey: access.ownerKey, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() });
  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set('client_id', appId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  const scopes = (process.env.FB_OAUTH_SCOPES || DEFAULT_SCOPES.join(','))
    .split(',')
    .map((scope) => scope.trim())
    .filter(Boolean);
  url.searchParams.set('scope', scopes.join(','));

  const response = NextResponse.redirect(url);
  response.cookies.set('facebook_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 600,
    path: '/',
  });
  return response;
}
