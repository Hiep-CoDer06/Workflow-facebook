import { NextResponse } from 'next/server';
import { checkWorkspaceAccess } from '@/lib/identity';
import { getOptimalSlots } from '@/lib/db-runtime';
import { analyzeOptimalSlots } from '@/lib/smartSchedule';
import { checkRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const rate = checkRateLimit(`optimal-slots:${access.email || 'local'}`, { limit: 3, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'Smart Schedule đang được phân tích quá thường xuyên.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
  return NextResponse.json({ slots: await getOptimalSlots(access.email || 'local-owner', 168) });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const result = await analyzeOptimalSlots(access.email || 'local-owner', { days: new URL(request.url).searchParams.get('days') });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Không thể phân tích optimal slots.' }, { status: 502 });
  }
}
