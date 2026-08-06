import { NextResponse } from 'next/server';
import { addAuditLog, deletePost, getPost, updatePost } from '@/lib/db-runtime';
import { checkWorkspaceRole } from '@/lib/identity';

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Number.isInteger).slice(0, 100) : [];
    const action = String(body.action || '');
    if (!ids.length || !['approve', 'schedule', 'delete'].includes(action)) return NextResponse.json({ error: 'Bulk action không hợp lệ.' }, { status: 400 });
    if (action === 'schedule' && (!body.scheduledAt || Date.parse(body.scheduledAt) <= Date.now())) return NextResponse.json({ error: 'Bulk schedule cần thời gian tương lai.' }, { status: 400 });
    let processed = 0;
    for (const id of ids) {
      const post = await getPost(id, access.ownerKey);
      if (!post) continue;
      if (action === 'delete') await deletePost(id, access.ownerKey);
      if (action === 'approve') await updatePost(id, { approval_status: 'approved', reason: 'bulk_approve' }, access.ownerKey);
      if (action === 'schedule') await updatePost(id, { status: 'scheduled', scheduled_at: body.scheduledAt, scheduled_timezone: body.timezone || 'Asia/Ho_Chi_Minh', reason: 'bulk_schedule' }, access.ownerKey);
      processed += 1;
    }
    await addAuditLog({ action: `bulk_${action}`, entity: 'posts', entityId: ids.join(','), actorEmail: access.email, ownerKey: access.ownerKey, details: { processed } });
    return NextResponse.json({ ok: true, processed });
  } catch (error) { return NextResponse.json({ error: error.message || 'Bulk action failed.' }, { status: 500 }); }
}
