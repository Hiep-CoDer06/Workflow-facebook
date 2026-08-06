import { NextResponse } from 'next/server';
import { addAuditLog, getAuditLogs, getJsonSetting, setJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return NextResponse.json({
    autopilotPaused: Boolean((await getJsonSetting('safety_controls', {}, access.email || 'local-owner')).autopilotPaused),
    audit: await getAuditLogs(12, access.email || 'local-owner'),
    allowlistConfigured: Boolean(process.env.WORKSPACE_ALLOWED_EMAILS),
    schedulerProtected: Boolean(process.env.SCHEDULER_KEY),
  });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const data = await request.json().catch(() => ({}));
    const paused = Boolean(data.autopilotPaused);
    await setJsonSetting('safety_controls', { autopilotPaused: paused }, access.email || 'local-owner');
  await addAuditLog({ action: paused ? 'paused' : 'resumed', entity: 'autopilot', actorEmail: access.email, ownerKey: access.email || 'local-owner' });
    return NextResponse.json({ autopilotPaused: paused });
  } catch (error) {
    console.error('POST /api/safety failed:', error);
    return NextResponse.json({ error: 'Không thể cập nhật Safety Center.' }, { status: 500 });
  }
}
