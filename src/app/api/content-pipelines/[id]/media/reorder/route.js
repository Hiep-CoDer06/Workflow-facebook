import { NextResponse } from 'next/server';
import { getContentPipeline, updateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function PATCH(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const ownerKey = access.email || 'local-owner';
    const pipeline = await getContentPipeline(ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    const order = Array.isArray(body.order) ? body.order.map(String) : [];
    if (order.length !== pipeline.media.length || new Set(order).size !== order.length || !order.every(item => pipeline.media.some(media => media.id === item))) return NextResponse.json({ error: 'Thứ tự media không hợp lệ.' }, { status: 400 });
    const media = order.map((mediaId, position) => ({ ...pipeline.media.find(item => item.id === mediaId), position }));
    const updated = await updateContentPipeline(ownerKey, id, { media }, body.expectedVersion ?? pipeline.version);
    return NextResponse.json({ pipeline: updated });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể sắp xếp media.') }, { status: error.status || 500 });
  }
}
