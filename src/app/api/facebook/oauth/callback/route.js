import { NextResponse } from 'next/server';
import { consumeOAuthState, getConnection, upsertConnection } from '@/lib/db-runtime';
import { encryptSecret } from '@/lib/secure';
import { checkRateLimit } from '@/lib/rateLimit';

const GRAPH_VERSION = 'v19.0';

export async function GET(request) {
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rate = checkRateLimit(`oauth-fb:${clientIp}`, { limit: 10, windowMs: 300_000 });
  if (!rate.allowed) {
    return NextResponse.redirect(new URL('/connections?facebook=error&reason=rate_limited', request.url));
  }
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const savedState = request.cookies.get('facebook_oauth_state')?.value;
  if (!code || !state || state !== savedState) {
    return NextResponse.redirect(new URL('/connections?facebook=error&reason=invalid_state', request.url));
  }

  try {
    const oauthState = await consumeOAuthState(state, 'facebook');
    if (!oauthState) return NextResponse.redirect(new URL('/connections?facebook=error&reason=expired_state', request.url));
    const redirectUri = process.env.FB_REDIRECT_URI || 'http://localhost:3000/api/facebook/oauth/callback';
    const tokenUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    tokenUrl.searchParams.set('client_id', process.env.FB_APP_ID);
    tokenUrl.searchParams.set('client_secret', process.env.FB_APP_SECRET);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', code);
    const tokenResponse = await fetch(tokenUrl);
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || tokenData.error) throw new Error(tokenData.error?.message || 'Không lấy được Facebook access token');

    const pagesUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts`);
    pagesUrl.searchParams.set('fields', 'id,name,access_token,picture');
    pagesUrl.searchParams.set('access_token', tokenData.access_token);
    const pagesResponse = await fetch(pagesUrl);
    const pagesData = await pagesResponse.json();
    if (!pagesResponse.ok || pagesData.error) throw new Error(pagesData.error?.message || 'Không lấy được danh sách Fanpage');

    const accounts = (pagesData.data || []).map(page => ({ id: page.id, name: page.name, picture: page.picture || null }));
    const pageTokens = Object.fromEntries((pagesData.data || []).filter(page => page.id && page.access_token).map(page => [page.id, page.access_token]));
    const existing = await getConnection(oauthState.owner_key, 'facebook');
    await upsertConnection({
      ownerKey: oauthState.owner_key,
      provider: 'facebook',
      secretEncrypted: encryptSecret(JSON.stringify({ userToken: tokenData.access_token, pageTokens, selectedPageId: null })),
      metadata: { ...(existing?.metadata || {}), accounts, selectedPageId: null, selectedPageName: null },
    });
    const response = NextResponse.redirect(new URL('/connections?facebook=connected', request.url));
    response.cookies.delete('facebook_oauth_state');
    return response;
  } catch (error) {
    console.error('Facebook OAuth callback failed:', error);
    return NextResponse.redirect(new URL('/connections?facebook=error&reason=callback_failed', request.url));
  }
}
