import { NextResponse } from 'next/server';
import { addAuditLog, updateInboxThread } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function PATCH(request, { params }) {
  const { id } = await params;
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const data = await request.json().catch(() => ({}));
    const thread = await updateInboxThread(id, {
      status: ['open', 'pending', 'resolved'].includes(data.status) ? data.status : undefined,
      priority: ['normal', 'high'].includes(data.priority) ? data.priority : undefined,
      sentiment: ['positive', 'neutral', 'negative'].includes(data.sentiment) ? data.sentiment : undefined,
      reply: data.reply === undefined ? undefined : String(data.reply).trim().slice(0, 2000),
    });
    if (!thread) return NextResponse.json({ error: 'Không tìm thấy hội thoại.' }, { status: 404 });
    await addAuditLog({ action: 'updated', entity: 'inbox_thread', entityId: thread.id, actorEmail: access.email, ownerKey: access.email || 'local-owner', details: data });
    return NextResponse.json(thread);
  } catch (error) {
    console.error('PATCH /api/inbox/[id] failed:', error);
    return NextResponse.json({ error: 'Không thể cập nhật hội thoại.' }, { status: 500 });
  }
}
