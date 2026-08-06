import { NextResponse } from 'next/server';
import { checkWorkspaceAccess } from '@/lib/identity';
import { getCampaignAnalytics } from '@/lib/campaignAnalytics';
import { checkRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const rate = checkRateLimit(`automation-analytics:${access.email || 'local'}`, { limit: 6, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'Analytics đang được tải quá thường xuyên.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
  try {
    return NextResponse.json(await getCampaignAnalytics(access.email || 'local-owner', { days: new URL(request.url).searchParams.get('days') }));
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Không thể tải Campaign Analytics.' }, { status: 502 });
  }
}
