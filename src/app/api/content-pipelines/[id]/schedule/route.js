import { NextResponse } from 'next/server';
import { createPost, addAuditLog } from '@/lib/db-runtime';
import { getContentPipeline, pipelineContent, updateContentPipeline } from '@/lib/content-pipelines';
import { getFacebookCredentials } from '@/lib/facebook';
import { checkWorkspaceRole, getWorkspaceIdentity } from '@/lib/identity';
import { parseStoredDate } from '@/lib/time';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function POST(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'reviewer']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (body.confirm !== true) return NextResponse.json({ error: 'Cần xác nhận trước khi lên lịch.' }, { status: 400 });
    const pipeline = await getContentPipeline(access.email || 'local-owner', id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    const content = pipelineContent(pipeline);
    if (!content) return NextResponse.json({ error: 'Nội dung bài viết đang trống.' }, { status: 400 });
    if (!pipeline.facebookPageId) return NextResponse.json({ error: 'Hãy chọn Fanpage trước khi lên lịch.' }, { status: 400 });
    const credentials = await getFacebookCredentials(access.email || 'local-owner');
    if (!credentials || credentials.pageId !== pipeline.facebookPageId) return NextResponse.json({ error: 'Facebook chưa được kết nối hợp lệ cho Fanpage này. Hãy kết nối lại trước khi lên lịch.' }, { status: 400 });
    if (pipeline.media.length > 1) return NextResponse.json({ error: 'Đăng nhiều ảnh (carousel) đang được chuẩn bị. Hiện bạn có thể lên lịch bài văn bản, một ảnh hoặc một video.' }, { status: 400 });
    const scheduled = parseStoredDate(pipeline.scheduledAt);
    if (!scheduled || scheduled.getTime() <= Date.now()) return NextResponse.json({ error: 'Thời gian đăng phải nằm trong tương lai.' }, { status: 400 });
    if (pipeline.linkedPostId) return NextResponse.json({ error: 'Pipeline này đã có một bài trong hàng đợi. Hãy chỉnh sửa lịch từ Lịch đăng.' }, { status: 409 });
    const first = pipeline.media[0];
    const post = await createPost({ owner_key: access.email || 'local-owner', title: pipeline.name, content, drive_file_id: first?.id || null, media_type: first ? (first.isVideo ? 'video' : 'photo') : 'none', platform: 'facebook', status: 'scheduled', approval_status: 'approved', scheduled_at: pipeline.scheduledAt, scheduled_timezone: pipeline.scheduledTimezone, ai_generated: Boolean(pipeline.generatedContent) });
    const updated = await updateContentPipeline(access.email || 'local-owner', id, { status: 'scheduled', linkedPostId: Number(post.id), currentStep: 4 }, body.expectedVersion ?? pipeline.version);
    await addAuditLog({ action: 'scheduled', entity: 'facebook_pipeline', entityId: id, actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { postId: post.id, scheduledAt: pipeline.scheduledAt } });
    return NextResponse.json({ pipeline: updated, post });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể lên lịch bài viết.') }, { status: error.status || 500 });
  }
}
