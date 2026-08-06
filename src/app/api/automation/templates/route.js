import { NextResponse } from 'next/server';
import { checkWorkspaceAccess, checkWorkspaceRole } from '@/lib/identity';
import { deleteCampaignTemplate, getCampaignTemplates, saveCampaignTemplate } from '@/lib/db-runtime';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const templates = await getCampaignTemplates(access.email || 'local-owner');
  if (new URL(request.url).searchParams.get('export') === '1') return new NextResponse(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), templates }, null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="wanghie-campaign-templates.json"' } });
  return NextResponse.json({ templates });
}

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) return NextResponse.json({ error: 'Tên template không được để trống.' }, { status: 400 });
    return NextResponse.json(await saveCampaignTemplate({ ownerKey: access.email || 'local-owner', name, config: body.config || {} }));
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Không thể lưu template.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Template ID không hợp lệ.' }, { status: 400 });
  await deleteCampaignTemplate(access.email || 'local-owner', id);
  return NextResponse.json({ ok: true });
}
