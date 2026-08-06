import { NextResponse } from 'next/server';
import { createTemplate, deleteTemplate, getTemplates } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return NextResponse.json(await getTemplates());
}

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const data = await request.json().catch(() => ({}));
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const content = typeof data.content === 'string' ? data.content.trim() : '';
    if (!name || !content) {
      return NextResponse.json({ error: 'Tên và nội dung template là bắt buộc' }, { status: 400 });
    }
    return NextResponse.json(await createTemplate({
      name,
      tone: data.tone || '',
      content,
      category: typeof data.category === 'string' ? data.category.trim().slice(0, 40) : 'general',
      tags: Array.isArray(data.tags) ? data.tags.join(',').slice(0, 250) : String(data.tags || '').slice(0, 250),
    }), { status: 201 });
  } catch (error) {
    console.error('POST /api/templates failed:', error);
    return NextResponse.json({ error: 'Không thể lưu template' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Thiếu template id' }, { status: 400 });
  await deleteTemplate(id);
  return NextResponse.json({ success: true });
}
