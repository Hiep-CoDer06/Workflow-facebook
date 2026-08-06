import { NextResponse } from 'next/server';
import { getAllPosts, getJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

function csvEscape(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const posts = await getAllPosts({ ownerKey: access.email || 'local-owner' });
  const format = new URL(request.url).searchParams.get('format') || 'json';
  if (format === 'csv') {
    const fields = ['id', 'title', 'content', 'media_url', 'media_type', 'platform', 'status', 'approval_status', 'scheduled_at', 'scheduled_timezone', 'published_at', 'fb_post_id', 'created_at'];
    const csv = [fields.join(','), ...posts.map(post => fields.map(field => csvEscape(post[field])).join(','))].join('\n');
    return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="wanghie-posts.csv"' } });
  }
  return NextResponse.json({ exportedAt: new Date().toISOString(), brand: await getJsonSetting('brand_profile', {}, access.email || 'local-owner'), posts });
}
