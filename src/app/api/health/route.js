import { NextResponse } from 'next/server';
import { getDuePosts, getJsonSetting } from '@/lib/db-runtime';
import { getFacebookStatus } from '@/lib/facebook';
import { getWorkspaceIdentity } from '@/lib/identity';
import { getDatabaseReadiness } from '@/lib/runtime';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const database = getDatabaseReadiness();
    if (!database.ready) return NextResponse.json({ ok: false, database }, { status: 503 });
    return NextResponse.json({
      ok: true,
      database,
      facebook: await getFacebookStatus(access.ownerKey),
      scheduler: { due: (await getDuePosts(access.ownerKey)).length },
      safety: { autopilotPaused: Boolean((await getJsonSetting('safety_controls', {}, access.ownerKey)).autopilotPaused) },
      auth: { allowlistConfigured: Boolean(process.env.WORKSPACE_ALLOWED_EMAILS) },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('GET /api/health failed:', error);
    return NextResponse.json({ ok: false, database: 'error' }, { status: 500 });
  }
}
