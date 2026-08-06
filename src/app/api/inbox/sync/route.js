import { NextResponse } from 'next/server';
import { addAuditLog, upsertInboxThread } from '@/lib/db-runtime';
import { getFacebookCredentials } from '@/lib/facebook';
import { checkWorkspaceAccess } from '@/lib/identity';

const GRAPH_VERSION = 'v19.0';

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const credentials = await getFacebookCredentials(access.email || 'local-owner');
  const token = process.env.FB_INBOX_ACCESS_TOKEN || credentials?.token;
  if (!credentials?.pageId || !token) return NextResponse.json({ live: false, permissionRequired: 'pages_messaging', synced: 0, error: 'Chưa cấu hình quyền Inbox Facebook.' });
  try {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${credentials.pageId}/conversations`);
    url.searchParams.set('fields', 'id,snippet,updated_time,participants');
    url.searchParams.set('limit', '25');
    url.searchParams.set('access_token', token);
    const response = await fetch(url);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) return NextResponse.json({ live: false, permissionRequired: 'pages_messaging', synced: 0, error: payload.error?.message || 'Facebook chưa cấp quyền Inbox.' }, { status: 502 });
    const threads = (payload.data || []).map(item => {
      const participant = item.participants?.data?.find(person => person.id !== credentials.pageId) || item.participants?.data?.[0];
      return upsertInboxThread({ externalId: item.id, senderName: participant?.name || 'Facebook user', message: item.snippet || 'Hội thoại Facebook mới', priority: 'normal', sentiment: 'neutral' });
    });
    await addAuditLog({ action: 'synced', entity: 'inbox', actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { count: threads.length } });
    return NextResponse.json({ live: true, synced: threads.length, threads });
  } catch (error) {
    console.error('POST /api/inbox/sync failed:', error);
    return NextResponse.json({ live: false, synced: 0, error: error.message || 'Không thể đồng bộ Inbox.' }, { status: 502 });
  }
}
