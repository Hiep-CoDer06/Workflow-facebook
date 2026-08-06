import { NextResponse } from 'next/server';
import { deleteConnection, getConnection, getConnectionSummaries, upsertConnection } from '@/lib/db-runtime';
import { getFacebookStatus } from '@/lib/facebook';
import { getGoogleConfig } from '@/lib/google';
import { getOpenAIKey } from '@/lib/ai';
import { getGeminiKey } from '@/lib/veo';
import { checkWorkspaceAccess } from '@/lib/identity';
import { encryptSecret, maskSecret } from '@/lib/secure';

export const dynamic = 'force-dynamic';

async function providerStatus(ownerKey, provider, summaries) {
  const summary = summaries.find(item => item.provider === provider);
  const metadata = summary?.metadata || {};
  if (provider === 'facebook') {
    const status = await getFacebookStatus(ownerKey);
    return { provider, connected: status.configured, label: status.pageName || 'Facebook', account: status.pageName || null, detail: status.configured ? 'Page access token đang hoạt động' : metadata.accounts?.length ? 'Đã kết nối, hãy chọn Page' : 'Chưa kết nối', metadata: { accounts: metadata.accounts || [], selectedPageId: metadata.selectedPageId || null } };
  }
  if (provider === 'google') {
    const config = await getGoogleConfig(ownerKey);
    return { provider, connected: config.connected, label: config.email || 'Google account', account: config.email, detail: config.connected ? 'Sheets và Drive sẵn sàng' : 'Chưa kết nối', metadata: { sheetId: config.sheetId || '', sheetName: config.sheetName, folderId: config.folderId || '' } };
  }
  if (provider === 'gemini') {
    const key = await getGeminiKey(ownerKey);
    return { provider, connected: Boolean(key), label: 'Gemini / Veo', account: null, detail: key ? `API key ${maskSecret(key)}` : 'Chưa kết nối', metadata: {} };
  }
  const key = await getOpenAIKey(ownerKey);
  return { provider, connected: Boolean(key), label: 'OpenAI', account: null, detail: key ? `API key ${maskSecret(key)}` : 'Chưa kết nối', metadata: {} };
}

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || 'local-owner';
  const summaries = await getConnectionSummaries(ownerKey);
  const connections = await Promise.all(['facebook', 'google', 'openai', 'gemini'].map(provider => providerStatus(ownerKey, provider, summaries)));
  return NextResponse.json({ ownerKey, connections, encryptionConfigured: Boolean(process.env.CONNECTION_ENCRYPTION_KEY) });
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const provider = String(body.provider || '').toLowerCase();
    const ownerKey = access.email || 'local-owner';
    if (!['google', 'openai', 'gemini'].includes(provider)) return NextResponse.json({ error: 'Provider không hợp lệ hoặc cần kết nối OAuth.' }, { status: 400 });
    const existing = await getConnection(ownerKey, provider);
    if (provider === 'openai' || provider === 'gemini') {
      const apiKey = String(body.apiKey || '').trim();
      if (apiKey.length < 20 || apiKey.length > 300) return NextResponse.json({ error: 'OpenAI API key không hợp lệ.' }, { status: 400 });
      await upsertConnection({ ownerKey, provider, secretEncrypted: encryptSecret(apiKey), metadata: { ...(existing?.metadata || {}), label: body.label ? String(body.label).slice(0, 120) : (provider === 'gemini' ? 'Gemini / Veo' : 'OpenAI') } });
    } else {
      const metadata = { ...(existing?.metadata || {}) };
      for (const [key, max] of [['sheetId', 300], ['sheetName', 100], ['folderId', 300]]) {
        if (body[key] !== undefined) metadata[key] = String(body[key] || '').trim().slice(0, max);
      }
      if (!existing?.secret_encrypted) return NextResponse.json({ error: 'Hãy kết nối Google OAuth trước khi lưu cấu hình Sheets/Drive.' }, { status: 400 });
      await upsertConnection({ ownerKey, provider, secretEncrypted: existing.secret_encrypted, metadata });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('POST /api/connections failed:', error);
    return NextResponse.json({ error: 'Không thể lưu kết nối.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const provider = new URL(request.url).searchParams.get('provider');
  if (!['facebook', 'google', 'openai', 'gemini'].includes(provider)) return NextResponse.json({ error: 'Provider không hợp lệ.' }, { status: 400 });
  await deleteConnection(access.email || 'local-owner', provider);
  return NextResponse.json({ success: true });
}
