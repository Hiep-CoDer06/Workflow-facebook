import { NextResponse } from 'next/server';
import { addAuditLog, createPublishAttempt, finishPublishAttempt, getPost, getSuccessfulPublishAttempt, markPostRetry, resetPostRetry, updatePost } from '@/lib/db-runtime';
import { getFacebookStatus, isRetryableFacebookError, publishToFacebook } from '@/lib/facebook';
import { getWorkspaceIdentity, checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  return NextResponse.json(await getFacebookStatus(access.ownerKey));
}

/**
 * Đăng bài lên Facebook, hỗ trợ:
 * 1. Text only → POST /{page_id}/feed
 * 2. Photo (URL hoặc Drive) → POST /{page_id}/photos (field: message)
 * 3. Video (URL hoặc Drive) → POST /{page_id}/videos (field: description)
 */
export async function POST(request) {
  let postId;
  let attemptId;
  let ownerKey = 'local-owner';
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'reviewer']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const rate = checkRateLimit(`fb-publish:${access.email || 'local'}`, { limit: 10, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Đăng bài quá nhanh. Vui lòng chờ một chút.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
    ownerKey = access.email || 'local-owner';
    const body = await request.json().catch(() => ({}));
    ({ postId } = body);
    if (postId) {
      const post = await getPost(postId, ownerKey);
      if (!post) return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
      const previousSuccess = await getSuccessfulPublishAttempt(postId);
      if (post.fb_post_id || previousSuccess) {
        const fbPostId = post.fb_post_id || previousSuccess.fb_post_id;
        await updatePost(postId, { status: 'published', fb_post_id: fbPostId }, ownerKey);
        return NextResponse.json({ success: true, deduplicated: true, fb_post_id: fbPostId, post_link: `https://facebook.com/${fbPostId}` });
      }
      if (post.status === 'publishing') {
        return NextResponse.json({ error: 'Bài viết đang được đăng, vui lòng chờ kết quả.' }, { status: 409 });
      }
      await updatePost(postId, { status: 'publishing' }, ownerKey);
      attemptId = await createPublishAttempt({ postId, source: body.source || 'manual' });
    }
    const result = await publishToFacebook({ ...body, ownerKey });

    // Update local DB
    if (postId) {
      await updatePost(postId, {
        status: 'published',
        published_at: new Date().toISOString().replace('T', ' ').substring(0, 19),
        fb_post_id: result.fbPostId,
      }, ownerKey);
      await resetPostRetry(postId, ownerKey);
    }
    if (attemptId) await finishPublishAttempt(attemptId, { status: 'success', fbPostId: result.fbPostId });
    if (postId) await addAuditLog({ action: 'published', entity: 'post', entityId: postId, ownerKey, details: { fbPostId: result.fbPostId } });

    return NextResponse.json({
      success: true,
      fb_post_id: result.fbPostId,
      post_link: result.postLink,
    });
  } catch (error) {
    if (postId) await markPostRetry(postId, error.message, { retryable: isRetryableFacebookError(error) }, ownerKey);
    if (attemptId) await finishPublishAttempt(attemptId, { status: 'failed', error: error.message });
    if (postId) await addAuditLog({ action: 'publish_failed', entity: 'post', entityId: postId, ownerKey, details: { error: error.message } });
    console.error('POST /api/facebook failed:', error);
    const status = error.code === 'FACEBOOK_NOT_CONFIGURED' || error.code === 'CONTENT_REQUIRED' ? 400 : 502;
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể đăng bài lên Facebook.') }, { status });
  }
}
