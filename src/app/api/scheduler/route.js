import { NextResponse } from 'next/server';
import { getDuePostPreview, isSchedulerAuthorized, runScheduledPublish } from '@/lib/scheduler';

export async function GET(request) {
  if (!(await isSchedulerAuthorized(request))) return NextResponse.json({ error: 'Scheduler key không hợp lệ' }, { status: 401 });
  return NextResponse.json(await getDuePostPreview());
}

export async function POST(request) {
  if (!(await isSchedulerAuthorized(request))) return NextResponse.json({ error: 'Scheduler key không hợp lệ' }, { status: 401 });
  return NextResponse.json(await runScheduledPublish());
}
