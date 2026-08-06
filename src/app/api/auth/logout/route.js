import { NextResponse } from 'next/server';
import { getWorkspaceSessionCookieOptions, WORKSPACE_SESSION_COOKIE } from '@/lib/session';

export async function POST() {
  const response = NextResponse.json({ authenticated: false, message: 'Đã đăng xuất.' });
  response.cookies.set(WORKSPACE_SESSION_COOKIE, '', { ...getWorkspaceSessionCookieOptions(), maxAge: 0 });
  return response;
}
