import {
  addAuditLog,
  claimDuePost,
  createPublishAttempt,
  finishPublishAttempt,
  getDuePosts,
  getJsonSetting,
  getSuccessfulPublishAttempt,
  markPostRetry,
  resetPostRetry,
  updatePost,
} from '@/lib/db-runtime';
import { isRetryableFacebookError, publishToFacebook } from '@/lib/facebook';
import { checkWorkspaceAccess } from '@/lib/identity';
import { runEnabledAutomations } from '@/lib/automation';

const DEFAULT_BATCH_SIZE = 10;

export async function isSchedulerAuthorized(request) {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get('authorization');
  if (cronSecret && authorization === `Bearer ${cronSecret}`) return true;

  const schedulerKey = process.env.SCHEDULER_KEY;
  if (schedulerKey) {
    return request.headers.get('x-scheduler-key') === schedulerKey
      || authorization === `Bearer ${schedulerKey}`;
  }

  if (process.env.NODE_ENV === 'production') return false;
  if (!process.env.WORKSPACE_ALLOWED_EMAILS) return true;
  return (await checkWorkspaceAccess(request)).allowed;
}

export async function getDuePostPreview() {
  const duePosts = await getDuePosts();
  return { due: duePosts.length, ids: duePosts.map(post => post.id) };
}

export async function runScheduledPublish({ runAutomation = true } = {}) {
  const allDuePosts = await getDuePosts();
  const batchSize = Math.min(25, Math.max(1, Number(process.env.SCHEDULER_BATCH_SIZE) || DEFAULT_BATCH_SIZE));
  const duePosts = allDuePosts.slice(0, batchSize);
  const results = [];

  for (const post of duePosts) {
    const ownerKey = post.owner_key || 'local-owner';
    if ((await getJsonSetting('safety_controls', {}, ownerKey)).autopilotPaused) {
      results.push({ id: post.id, success: false, skipped: true, reason: 'autopilot_paused' });
      continue;
    }
    const previousSuccess = await getSuccessfulPublishAttempt(post.id);
    if (post.fb_post_id || previousSuccess) {
      const fbPostId = post.fb_post_id || previousSuccess.fb_post_id;
      await updatePost(post.id, { status: 'published', fb_post_id: fbPostId, next_retry_at: null, last_error: null });
      results.push({ id: post.id, success: true, deduplicated: true, postLink: `https://facebook.com/${fbPostId}` });
      continue;
    }

    if (!await claimDuePost(post.id)) {
      results.push({ id: post.id, success: false, skipped: true, reason: 'already_claimed' });
      continue;
    }

    const attemptId = await createPublishAttempt({ postId: post.id, source: 'scheduler' });
    try {
      const result = await publishToFacebook({
        content: post.content,
        mediaUrl: post.media_url,
        mediaType: post.media_type,
        driveFileId: post.drive_file_id,
        ownerKey,
      });
      await finishPublishAttempt(attemptId, { status: 'success', fbPostId: result.fbPostId });
      await resetPostRetry(post.id);
      await addAuditLog({ action: 'published_by_scheduler', entity: 'post', entityId: post.id, ownerKey, details: { fbPostId: result.fbPostId } });
      await updatePost(post.id, {
        status: 'published',
        published_at: new Date().toISOString().replace('T', ' ').substring(0, 19),
        fb_post_id: result.fbPostId,
      });
      results.push({ id: post.id, success: true, postLink: result.postLink });
    } catch (error) {
      await markPostRetry(post.id, error.message, { retryable: isRetryableFacebookError(error) });
      await finishPublishAttempt(attemptId, { status: 'failed', error: error.message });
      await addAuditLog({ action: 'scheduler_failed', entity: 'post', entityId: post.id, ownerKey, details: { error: error.message } });
      console.error(`Scheduled post ${post.id} failed:`, error);
      results.push({ id: post.id, success: false, error: error.message });
    }
  }

  const automation = runAutomation ? await runEnabledAutomations() : [];
  return {
    processed: results.length,
    remaining: Math.max(0, allDuePosts.length - results.length),
    results,
    automation,
  };
}

export async function runScheduledAutomation() {
  return { paused: false, automation: await runEnabledAutomations() };
}
