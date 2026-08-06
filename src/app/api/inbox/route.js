import { NextResponse } from 'next/server';
import { addAuditLog, createInboxThread, getInboxThreads } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const { searchParams } = new URL(request.url);
  return NextResponse.json({
    configured: Boolean(process.env.FB_INBOX_ACCESS_TOKEN),
    permissionRequired: 'pages_messaging',
    threads: await getInboxThreads({ status: searchParams.get('status') || 'all', search: searchParams.get('search') || '' }),
  });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const data = await request.json().catch(() => ({}));
    const senderName = String(data.senderName || '').trim().slice(0, 120);
    const message = String(data.message || '').trim().slice(0, 2000);
    if (!senderName || !message) return NextResponse.json({ error: 'Cần có tên khách hàng và nội dung hội thoại.' }, { status: 400 });
    const thread = await createInboxThread({ senderName, message, priority: data.priority === 'high' ? 'high' : 'normal', sentiment: data.sentiment || 'neutral' });
    await addAuditLog({ action: 'created', entity: 'inbox_thread', entityId: thread.id, actorEmail: access.email, ownerKey: access.email || 'local-owner' });
    return NextResponse.json(thread, { status: 201 });
  } catch (error) {
    console.error('POST /api/inbox failed:', error);
    return NextResponse.json({ error: 'Không thể thêm hội thoại.' }, { status: 500 });
  }
}
