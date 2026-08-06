import { NextResponse } from 'next/server';
import { isSchedulerAuthorized, runScheduledAutomation } from '@/lib/scheduler';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request) {
  if (!(await isSchedulerAuthorized(request))) return NextResponse.json({ error: 'Cron secret không hợp lệ' }, { status: 401 });
  return NextResponse.json(await runScheduledAutomation());
}
