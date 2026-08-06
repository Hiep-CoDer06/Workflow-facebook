import { NextResponse } from 'next/server';
import { getOAuthClient } from '@/lib/google';
import { consumeOAuthState, getConnection, upsertConnection } from '@/lib/db-runtime';
import { encryptSecret } from '@/lib/secure';
import { checkRateLimit } from '@/lib/rateLimit';

export async function GET(request) {
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rate = checkRateLimit(`oauth-google:${clientIp}`, { limit: 10, windowMs: 300_000 });
  if (!rate.allowed) {
    return NextResponse.redirect(new URL('/connections?google=error&reason=rate_limited', request.url));
  }
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const savedState = request.cookies.get('google_oauth_state')?.value;

  if (!code || !state || state !== savedState) {
    return NextResponse.redirect(new URL('/connections?google=error&reason=invalid_state', request.url));
  }

  try {
    const oauthState = await consumeOAuthState(state, 'google');
    if (!oauthState) return NextResponse.redirect(new URL('/connections?google=error&reason=expired_state', request.url));
    const { tokens } = await getOAuthClient().getToken(code);
    if (!tokens.refresh_token) throw new Error('Google không trả về refresh token. Hãy thử kết nối lại.');
    const existing = await getConnection(oauthState.owner_key, 'google');
    await upsertConnection({ ownerKey: oauthState.owner_key, provider: 'google', secretEncrypted: encryptSecret(tokens.refresh_token), metadata: { ...(existing?.metadata || {}) } });
    const response = NextResponse.redirect(new URL('/connections?google=connected', request.url));
    response.cookies.delete('google_oauth_state');
    return response;
  } catch (error) {
    console.error('Google OAuth callback failed:', error);
    return NextResponse.redirect(new URL('/connections?google=error&reason=callback_failed', request.url));
  }
}
