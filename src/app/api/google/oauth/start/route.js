import { NextResponse } from 'next/server';
import { getOAuthClient } from '@/lib/google';
import { createOAuthState } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json({ error: 'Thiếu GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET' }, { status: 500 });
  }

  const state = crypto.randomUUID();
  await createOAuthState({ state, provider: 'google', ownerKey: access.ownerKey, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() });
  const authUrl = getOAuthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive.readonly',
    ],
    state,
  });
  const response = NextResponse.redirect(authUrl);
  response.cookies.set('google_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 600,
    path: '/',
  });
  return response;
}
