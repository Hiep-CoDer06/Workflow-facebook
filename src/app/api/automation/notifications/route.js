import { NextResponse } from 'next/server';
import { checkWorkspaceAccess } from '@/lib/identity';
import { deleteNotificationChannel, getNotificationChannels, getNotificationLogs, upsertNotificationChannel } from '@/lib/db-runtime';
import { encryptSecret } from '@/lib/secure';

const PROVIDERS = new Set(['webhook', 'discord', 'slack', 'telegram']);

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || 'local-owner';
  return NextResponse.json({ channels: await getNotificationChannels(ownerKey), logs: await getNotificationLogs(ownerKey, 30) });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const provider = String(body.provider || '').toLowerCase();
    const url = String(body.url || '').trim();
    if (!PROVIDERS.has(provider)) return NextResponse.json({ error: 'Kênh notification không hợp lệ.' }, { status: 400 });
    if (!url || url.length > 2000) return NextResponse.json({ error: 'Webhook URL không hợp lệ.' }, { status: 400 });
    if (!/^https:\/\/[^\s]+$/i.test(url)) return NextResponse.json({ error: 'Webhook phải dùng HTTPS.' }, { status: 400 });
    const metadata = provider === 'telegram' ? { chatId: String(body.chatId || '').trim().slice(0, 120) } : {};
    if (provider === 'telegram' && !metadata.chatId) return NextResponse.json({ error: 'Telegram cần chat ID.' }, { status: 400 });
    const result = await upsertNotificationChannel({ ownerKey: access.email || 'local-owner', provider, secretEncrypted: encryptSecret(url), metadata, enabled: body.enabled !== false });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Không thể lưu notification channel.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const provider = String(new URL(request.url).searchParams.get('provider') || '').toLowerCase();
  if (!PROVIDERS.has(provider)) return NextResponse.json({ error: 'Kênh notification không hợp lệ.' }, { status: 400 });
  await deleteNotificationChannel(access.email || 'local-owner', provider);
  return NextResponse.json({ ok: true });
}
