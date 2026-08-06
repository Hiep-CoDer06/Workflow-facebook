import { NextResponse } from 'next/server';

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB

export function middleware(request) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Request quá lớn.' },
      { status: 413 },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
