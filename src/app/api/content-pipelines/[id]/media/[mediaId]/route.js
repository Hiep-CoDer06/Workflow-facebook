import { NextResponse } from 'next/server';
import { getContentPipeline, updateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function DELETE(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id, mediaId } = await params;
    const ownerKey = access.email || 'local-owner';
    const pipeline = await getContentPipeline(ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    const media = pipeline.media.filter(item => item.id !== mediaId).map((item, position) => ({ ...item, position }));
    if (media.length === pipeline.media.length) return NextResponse.json({ error: 'Không tìm thấy media trong pipeline.' }, { status: 404 });
    const updated = await updateContentPipeline(ownerKey, id, { media, postFormat: media.length ? pipeline.postFormat : 'text' }, null);
    return NextResponse.json({ pipeline: updated });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể bỏ media khỏi bài viết.') }, { status: error.status || 500 });
  }
}
