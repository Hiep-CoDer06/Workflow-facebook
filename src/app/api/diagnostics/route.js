import { NextResponse } from 'next/server';
import { getDuePosts, getJsonSetting, getStats } from '@/lib/db-runtime';
import { getFacebookStatus } from '@/lib/facebook';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const ownerKey = access.email || 'local-owner';
    const stats = await getStats(ownerKey);
    return NextResponse.json({
      ok: true,
      version: process.env.npm_package_version || '1.0.0',
      node: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      database: { ok: true, posts: stats.total },
      facebook: await getFacebookStatus(ownerKey),
      scheduler: { due: (await getDuePosts(ownerKey)).length, paused: Boolean((await getJsonSetting('safety_controls', {}, ownerKey)).autopilotPaused) },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('GET /api/diagnostics failed:', error);
    return NextResponse.json({ ok: false, error: 'Diagnostics không thể hoàn tất.' }, { status: 500 });
  }
}
