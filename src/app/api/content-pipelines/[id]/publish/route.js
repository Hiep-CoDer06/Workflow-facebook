import { NextResponse } from 'next/server';
import { addAuditLog, createPost, updatePost } from '@/lib/db-runtime';
import { getContentPipeline, pipelineContent, updateContentPipeline } from '@/lib/content-pipelines';
import { getFacebookCredentials, publishToFacebook } from '@/lib/facebook';
import { checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

export async function POST(request, { params }) {
  let ownerKey = 'local-owner';
  let pipeline;
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'reviewer']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    ownerKey = access.email || 'local-owner';
    const rate = checkRateLimit(`pipeline-publish:${ownerKey}`, { limit: 8, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Đăng bài quá nhanh. Vui lòng chờ một chút.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (body.confirm !== true) return NextResponse.json({ error: 'Cần xác nhận trước khi đăng bài.' }, { status: 400 });
    pipeline = await getContentPipeline(ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    if (pipeline.externalPostId) return NextResponse.json({ success: true, deduplicated: true, fb_post_id: pipeline.externalPostId, post_link: `https://facebook.com/${pipeline.externalPostId}` });
    if (pipeline.status === 'publishing') return NextResponse.json({ error: 'Pipeline đang được xuất bản. Vui lòng chờ kết quả.' }, { status: 409 });
    const content = pipelineContent(pipeline);
    if (!content) return NextResponse.json({ error: 'Nội dung bài viết đang trống.' }, { status: 400 });
    const credentials = await getFacebookCredentials(ownerKey);
    if (!credentials) return NextResponse.json({ error: 'Facebook chưa được kết nối hoặc token đã hết hạn. Hãy kết nối lại trước khi đăng.' }, { status: 400 });
    if (!pipeline.facebookPageId || pipeline.facebookPageId !== credentials.pageId) return NextResponse.json({ error: 'Fanpage đã chọn không khớp với kết nối Facebook hiện tại. Hãy chọn lại Fanpage.' }, { status: 400 });
    if (pipeline.media.length > 1) return NextResponse.json({ error: 'Đăng nhiều ảnh (carousel) đang được chuẩn bị. Hiện bạn có thể đăng bài văn bản, một ảnh hoặc một video.' }, { status: 400 });
    const publishing = await updateContentPipeline(ownerKey, id, { status: 'publishing', currentStep: 4, failureReasonSafe: null }, body.expectedVersion ?? pipeline.version);
    const first = publishing.media[0];
    const post = await createPost({ owner_key: ownerKey, title: publishing.name, content, drive_file_id: first?.id || null, media_type: first ? (first.isVideo ? 'video' : 'photo') : 'none', platform: 'facebook', status: 'draft', approval_status: 'approved', ai_generated: Boolean(publishing.generatedContent) });
    const result = await publishToFacebook({ content, driveFileId: first?.id || null, mediaType: first ? (first.isVideo ? 'video' : 'photo') : 'none', ownerKey });
    await updatePost(post.id, { status: 'published', published_at: new Date().toISOString(), fb_post_id: result.fbPostId }, ownerKey);
    const updated = await updateContentPipeline(ownerKey, id, { status: 'published', externalPostId: result.fbPostId, publishedAt: new Date().toISOString(), linkedPostId: Number(post.id), failureReasonSafe: null }, publishing.version);
    await addAuditLog({ action: 'published', entity: 'facebook_pipeline', entityId: id, actorEmail: access.email, ownerKey, details: { postId: post.id, fbPostId: result.fbPostId } });
    return NextResponse.json({ success: true, pipeline: updated, fb_post_id: result.fbPostId, post_link: result.postLink });
  } catch (error) {
    if (pipeline) await updateContentPipeline(ownerKey, pipeline.id, { status: 'failed', failureReasonSafe: safeErrorMessage(error, 'Facebook không thể đăng bài. Hãy thử lại.') }, null).catch(() => {});
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể đăng bài lên Facebook.') }, { status: error.status || 502 });
  }
}
