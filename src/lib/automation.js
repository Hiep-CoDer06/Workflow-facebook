import crypto from 'crypto';
import { addAutomationEvent, claimAutomationJob, createAutomationRun, getAllPosts, getAutomationConfig, getAutomationJob, getAutomationUsage, getEnabledAutomationOwners, getJsonSetting, markAutomationJobRetry, setAutomationRunResult, updateAutomationJob, updateAutomationRun } from '@/lib/db-runtime';
import { evaluateContent } from '@/lib/contentGuard';
import { scoreContent } from '@/lib/contentIntelligence';
import { scoreContentWithAI } from '@/lib/aiQuality';
import { generateAIVariants } from '@/lib/ai';
import { getFacebookCredentials, publishToFacebook } from '@/lib/facebook';
import { getGoogleConfig, listDriveFiles, readSheet, updateSheetRow, uploadDriveFile } from '@/lib/google';
import { downloadVeoVideo, isGeminiConfigured, pollVeoGeneration, startVeoGeneration } from '@/lib/veo';
import { getBestSmartSlot } from '@/lib/smartSchedule';
import { notifyCampaign } from '@/lib/notifications';

function fold(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function contentHash(content) { return crypto.createHash('sha256').update(String(content || '').trim()).digest('hex'); }
function isPosted(row) { const status = fold(row.status); return Boolean(row.postLink) || status.includes('da dang') || status.includes('published'); }
function isApproved(row) { const status = fold(row.status); const note = fold(row.automationNote); return status.includes('da duyet') || status === 'approved' || note.includes('approved') || note.includes('da duyet'); }
function isActiveJob(job) { return Boolean(job && ['processing', 'generating', 'ready', 'review'].includes(job.status)); }
function isRetryable(error) { return error?.code === 'FACEBOOK_TIMEOUT' || error?.code === 'ETIMEDOUT' || error?.status === 429 || Number(error?.status) >= 500; }
function isConfigurationError(error) { return ['FACEBOOK_NOT_CONFIGURED', 'VEO_NOT_CONFIGURED', 'AUTOMATION_LIMIT', 'AUTOMATION_QUALITY'].includes(error?.code) || /chưa kết nối|chưa cấu hình|thiếu|giới hạn|chất lượng/i.test(error?.message || ''); }
function parseVideoRef(videoRef) { const value = String(videoRef || '').trim(); if (value.startsWith('drive://')) return { driveFileId: value.slice(8) }; if (/^https?:\/\//i.test(value)) return { mediaUrl: value }; return {}; }
function timeParts(date, timezone) { try { return Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: timezone || 'Asia/Ho_Chi_Minh', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value])); } catch { return Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value])); } }
function weekdayNumber(value) { return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[value] ?? 0; }
async function isWithinSchedule(config, ownerKey, date = new Date()) {
  const parts = timeParts(date, config.timezone);
  if (config.skipWeekends && ['Sat', 'Sun'].includes(parts.weekday)) return false;
  const current = Number(parts.hour) * 60 + Number(parts.minute);
  if (config.smartScheduleEnabled && config.scheduleStrategy === 'smart') {
    const optimal = await getBestSmartSlot(ownerKey, weekdayNumber(parts.weekday), { start: config.scheduleStart, end: config.scheduleEnd });
    if (optimal) return Math.abs(current - optimal.hour * 60) <= Number(config.smartWindowMinutes || 60);
  }
  const start = String(config.scheduleStart || '00:00').split(':').map(Number);
  const end = String(config.scheduleEnd || '23:59').split(':').map(Number);
  const startMinutes = start[0] * 60 + start[1];
  const endMinutes = end[0] * 60 + end[1];
  return startMinutes <= endMinutes ? current >= startMinutes && current <= endMinutes : current >= startMinutes || current <= endMinutes;
}
function nextRetryTomorrow() { return new Date(Date.now() + 24 * 60 * 60_000).toISOString(); }
function getVariant(config, row) {
  const variants = Array.isArray(config.variantStyles) ? config.variantStyles.filter(item => item?.visualStyle || item?.promptTemplate) : [];
  const count = Math.min(3, Math.max(1, Number(config.variantCount || 1)));
  if (count <= 1 || !variants.length) return { id: 'control', group: null, style: config.visualStyle, aspectRatio: config.aspectRatio, promptTemplate: config.promptTemplate };
  const index = row.rowIndex % Math.min(count, variants.length);
  const selected = variants[index] || variants[0];
  return { id: `v${index + 1}`, group: `row-${row.rowIndex}-${contentHash(row.content).slice(0, 10)}`, style: selected.visualStyle || config.visualStyle, aspectRatio: selected.aspectRatio || config.aspectRatio, promptTemplate: selected.promptTemplate || config.promptTemplate };
}
function buildPrompt(row, config, variant) {
  const base = String(variant.promptTemplate || config.promptTemplate || '').trim() || 'Create a polished social media video for Facebook based on the content below.';
  return `${base}\nFormat: ${variant.aspectRatio || config.aspectRatio}. Style: ${variant.style || 'clean social reel'}. Brand: ${config.brandName || 'WangHie workspace'}. Brand colors: ${config.brandColors || 'not specified'}. Keep visuals natural, modern and brand-safe. Do not render long paragraphs of text; use short visual cues only. Content: ${String(row.content || '').slice(0, 4000)}`;
}
function addEvent(job, step, status, message, details = null) { if (job?.id) void addAutomationEvent({ jobId: job.id, step, status, message, details }).catch(() => {}); }
function safeNotify(input) { void notifyCampaign(input).catch(() => {}); }
async function resolveFallback({ ownerKey, config, originalError }) {
  if (config.fallbackMode === 'text') return { mediaType: 'none', fallback: 'text' };
  if (config.fallbackMode === 'image') { const files = await listDriveFiles(undefined, ownerKey); const image = files.find(file => file.isImage); if (image) return { driveFileId: image.id, mediaType: 'photo', fallback: 'image' }; }
  throw originalError;
}
function eligibleRow(row, job, config) {
  if (isPosted(row) || !String(row.content || '').trim()) return false;
  if (isActiveJob(job)) return true;
  if (config.requiredTag && !fold(`${row.topic || ''} ${row.content || ''}`).includes(fold(config.requiredTag))) return false;
  const allowed = Array.isArray(config.onlyStatuses) ? config.onlyStatuses.map(fold).filter(Boolean) : [];
  return allowed.length === 0 || allowed.includes(fold(row.status)) || !String(row.status || '').trim();
}

async function processRow({ row, ownerKey, config, runId = null }) {
  const existingJob = await getAutomationJob(ownerKey, row.rowIndex);
  if (isPosted(row)) return { rowIndex: row.rowIndex, status: 'already_posted' };
  if (!String(row.content || '').trim()) { await updateSheetRow(row.rowIndex, 'Lỗi - Thiếu nội dung', row.postLink || '', ownerKey, undefined, 'Cột D chưa có nội dung.'); return { rowIndex: row.rowIndex, status: 'missing_content' }; }
  if (!isActiveJob(existingJob) && !await isWithinSchedule(config, ownerKey)) return { rowIndex: row.rowIndex, status: 'outside_schedule' };
  if (config.mode === 'create_only' && existingJob?.status === 'ready') return { rowIndex: row.rowIndex, status: 'video_ready' };
  if (config.mode === 'approve_first' && existingJob?.status === 'ready' && !isApproved(row)) return { rowIndex: row.rowIndex, status: 'waiting_approval' };

  const quality = scoreContent(row.content);
  const guard = evaluateContent({ content: row.content, existingPosts: await getAllPosts({ ownerKey }), mediaType: 'video' });
  let aiScore = null;
  if (config.aiQualityGateEnabled || config.remixEnabled) { try { aiScore = await scoreContentWithAI({ content: row.content, ownerKey }); } catch (error) { if (existingJob) addEvent(existingJob, 'ai_quality', 'warning', error.message); } }
  const aiBlocked = aiScore?.available && (aiScore.safe === false || aiScore.overall < Number(config.aiQualityThreshold || 70));
  const qualityOverride = isApproved(row);
  if (config.qualityGateEnabled && !qualityOverride && (quality.score < config.qualityThreshold || guard.blocked || (config.aiQualityGateEnabled && aiBlocked))) {
    const claimedForReview = await claimAutomationJob({ ownerKey, rowIndex: row.rowIndex, contentHash: contentHash(row.content) });
    if (!claimedForReview) return { rowIndex: row.rowIndex, status: 'locked_or_done' };
    const message = guard.blocked ? guard.blockers.map(item => item.detail).join(' ') : aiBlocked ? `AI score ${aiScore.overall}/${config.aiQualityThreshold}.` : `Điểm chất lượng ${quality.score}/${config.qualityThreshold}.`;
    await updateAutomationJob(claimedForReview.id, { status: 'review', locked_at: null, last_error: message, ai_score: aiScore?.overall ?? null, run_id: runId });
    addEvent(claimedForReview, 'quality_gate', 'review', message, { score: quality.score, aiScore, blockers: guard.blockers });
    await updateSheetRow(row.rowIndex, 'Cần duyệt chất lượng', row.postLink || '', ownerKey, row.videoUrl || undefined, message);
    safeNotify({ ownerKey, event: 'quality_gate_review', message, payload: { rowIndex: row.rowIndex, score: quality.score, aiScore: aiScore?.overall || null } });
    return { rowIndex: row.rowIndex, status: 'quality_review', score: quality.score, aiScore: aiScore?.overall || null };
  }

  const claimed = await claimAutomationJob({ ownerKey, rowIndex: row.rowIndex, contentHash: contentHash(row.content) });
  if (!claimed) return { rowIndex: row.rowIndex, status: 'locked_or_done' };
  const variant = getVariant(config, row);
  await updateAutomationJob(claimed.id, { variant_group: variant.group, variant_id: variant.id, run_id: runId, ai_score: aiScore?.overall ?? null });
  addEvent(claimed, 'sheet_read', 'success', 'Đã đọc và khóa dòng Sheet để xử lý.');

  try {
    const googleConfig = await getGoogleConfig(ownerKey);
    let { driveFileId, mediaUrl } = parseVideoRef(row.videoUrl || claimed.video_ref);
    let mediaType = driveFileId || mediaUrl ? 'video' : 'none';
    let job = await getAutomationJob(ownerKey, row.rowIndex) || claimed;

    if (!driveFileId && !mediaUrl && config.createVideoIfMissing) {
      const usage = await getAutomationUsage(ownerKey);
      if (usage.videosToday >= config.maxVideosPerDay) { const message = `Đã đạt giới hạn ${config.maxVideosPerDay} video/ngày.`; await updateAutomationJob(job.id, { status: 'failed', retry_count: 0, next_retry_at: nextRetryTomorrow(), last_error: message, locked_at: null }); addEvent(job, 'limit', 'blocked', message); await updateSheetRow(row.rowIndex, 'Chờ hạn mức', row.postLink || '', ownerKey, undefined, message); safeNotify({ ownerKey, event: 'daily_video_limit', message }); return { rowIndex: row.rowIndex, status: 'daily_video_limit' }; }
      if (!await isGeminiConfigured(ownerKey)) throw Object.assign(new Error('Chưa kết nối Gemini/Veo cho tài khoản này.'), { code: 'VEO_NOT_CONFIGURED' });
      try {
        if (job.operation_name) {
          addEvent(job, 'video_generation', 'running', 'Đang kiểm tra tiến trình Veo.');
          const poll = await pollVeoGeneration(job.operation_name, ownerKey);
          if (!poll.done) { await updateAutomationJob(job.id, { status: 'generating', locked_at: null }); await updateSheetRow(row.rowIndex, 'Đang tạo video', row.postLink || '', ownerKey, undefined, 'Veo đang xử lý; scheduler sẽ kiểm tra lại.'); return { rowIndex: row.rowIndex, status: 'generating' }; }
          if (!poll.videoUri) throw new Error('Veo hoàn tất nhưng không trả về video URI.');
          if (!googleConfig.folderId) throw new Error('Chưa cấu hình Google Drive folder ID để lưu video.');
          const buffer = await downloadVeoVideo(poll.videoUri, ownerKey);
          const file = await uploadDriveFile({ buffer, fileName: `wanghie-row-${row.rowIndex}-${Date.now()}.mp4`, mimeType: 'video/mp4', ownerKey });
          driveFileId = file.id; mediaType = 'video';
          await updateAutomationJob(job.id, { status: 'ready', operation_name: null, video_ref: `drive://${file.id}`, video_created_at: new Date().toISOString(), locked_at: null });
          addEvent(job, 'drive_upload', 'success', 'Video đã được lưu vào Google Drive.', { fileId: file.id });
          await updateSheetRow(row.rowIndex, 'Đã tạo video', row.postLink || '', ownerKey, `drive://${file.id}`, 'Video đã sẵn sàng trong Google Drive.');
          job = await getAutomationJob(ownerKey, row.rowIndex) || job;
        } else {
          const operation = await startVeoGeneration({ prompt: buildPrompt(row, config, variant), aspectRatio: variant.aspectRatio || config.aspectRatio, duration: config.duration, ownerKey });
          await updateAutomationJob(job.id, { status: 'generating', operation_name: operation.operationName, locked_at: null });
          addEvent(job, 'video_generation', 'started', 'Đã gửi nội dung sang Veo.', { operationName: operation.operationName, variant: variant.id });
          await updateSheetRow(row.rowIndex, 'Đang tạo video', row.postLink || '', ownerKey, undefined, 'Veo đang xử lý; scheduler sẽ kiểm tra lại.');
          return { rowIndex: row.rowIndex, status: 'started_video', operationName: operation.operationName, variant: variant.id };
        }
      } catch (videoError) { const fallback = await resolveFallback({ ownerKey, config, originalError: videoError }); driveFileId = fallback.driveFileId; mediaType = fallback.mediaType; addEvent(job, 'fallback', 'warning', `Veo lỗi; chuyển sang fallback ${fallback.fallback}.`, { error: videoError.message }); }
    }
    if (!driveFileId && !mediaUrl && !config.createVideoIfMissing && config.fallbackMode !== 'pause') { const fallback = await resolveFallback({ ownerKey, config, originalError: new Error('Không có video trong Google Sheet.') }); driveFileId = fallback.driveFileId; mediaType = fallback.mediaType; addEvent(job, 'fallback', 'warning', `Không có video; dùng fallback ${fallback.fallback}.`); }
    if (!driveFileId && !mediaUrl && config.fallbackMode !== 'text') throw new Error('Không có video để đăng.');
    if (!driveFileId && !mediaUrl && config.fallbackMode === 'text') mediaType = 'none';

    let caption = row.content;
    if (config.remixEnabled && !job.caption_variant) {
      try { const variants = await generateAIVariants({ content: row.content, count: config.remixCount || 3, ownerKey }); if (variants.length) caption = config.remixMode === 'best_score' ? variants.sort((a, b) => scoreContent(b).score - scoreContent(a).score)[0] : variants[0]; await updateAutomationJob(job.id, { caption_variant: caption }); addEvent(job, 'content_remix', 'success', 'Đã tạo biến thể caption bằng AI.', { count: variants.length, selected: config.remixMode || 'approve_first' }); } catch (error) { addEvent(job, 'content_remix', 'warning', `Không tạo được caption remix: ${error.message}`); }
    } else if (job.caption_variant) caption = job.caption_variant;
    const waitingApproval = config.mode === 'approve_first' && !isApproved(row);
    if (config.mode === 'create_only' || waitingApproval) { const status = waitingApproval ? 'Chờ duyệt' : 'Đã tạo video'; await updateAutomationJob(job.id, { status: 'ready', video_ref: driveFileId ? `drive://${driveFileId}` : (mediaUrl || null), locked_at: null }); await updateSheetRow(row.rowIndex, status, row.postLink || '', ownerKey, driveFileId ? `drive://${driveFileId}` : (mediaUrl || undefined), waitingApproval ? 'Video đã tạo; cần duyệt trước khi đăng.' : 'Chế độ chỉ tạo video.'); addEvent(job, waitingApproval ? 'approval' : 'complete', 'waiting', waitingApproval ? 'Đang chờ duyệt trước khi đăng.' : 'Video đã sẵn sàng.'); return { rowIndex: row.rowIndex, status: waitingApproval ? 'waiting_approval' : 'video_ready', variant: variant.id }; }

    const usage = await getAutomationUsage(ownerKey);
    if (usage.publishedToday >= config.maxPostsPerDay) { const message = `Đã đạt giới hạn ${config.maxPostsPerDay} bài/ngày.`; await updateAutomationJob(job.id, { status: 'ready', next_retry_at: nextRetryTomorrow(), locked_at: null, last_error: message }); addEvent(job, 'limit', 'blocked', message); await updateSheetRow(row.rowIndex, 'Chờ hạn mức', row.postLink || '', ownerKey, driveFileId ? `drive://${driveFileId}` : (mediaUrl || undefined), message); safeNotify({ ownerKey, event: 'daily_post_limit', message }); return { rowIndex: row.rowIndex, status: 'daily_post_limit' }; }
    if (usage.lastPublished) { const elapsed = Date.now() - Date.parse(String(usage.lastPublished).replace(' ', 'T')); if (!Number.isNaN(elapsed) && elapsed < config.minGapMinutes * 60_000) { await updateAutomationJob(job.id, { status: 'ready', next_retry_at: new Date(Date.now() + (config.minGapMinutes * 60_000 - elapsed)).toISOString(), locked_at: null }); return { rowIndex: row.rowIndex, status: 'waiting_gap' }; } }
    if (!await getFacebookCredentials(ownerKey)) throw Object.assign(new Error('Chưa kết nối Facebook cho tài khoản này.'), { code: 'FACEBOOK_NOT_CONFIGURED' });
    const result = await publishToFacebook({ content: caption, driveFileId, mediaUrl, mediaType, ownerKey });
    const videoRef = driveFileId ? `drive://${driveFileId}` : (mediaUrl || '');
    await updateSheetRow(row.rowIndex, 'Đã đăng', result.postLink || '', ownerKey, videoRef || undefined, 'Automation hoàn tất.');
    await updateAutomationJob(job.id, { status: 'published', video_ref: videoRef || null, post_link: result.postLink || '', fb_post_id: result.fbPostId || null, locked_at: null, last_error: null });
    addEvent(job, 'facebook_publish', 'success', 'Đã đăng thành công lên Facebook.', { postLink: result.postLink, variant: variant.id });
    safeNotify({ ownerKey, event: 'post_published', message: 'Automation đã đăng thành công lên Facebook.', payload: { rowIndex: row.rowIndex, postLink: result.postLink, variant: variant.id } });
    return { rowIndex: row.rowIndex, status: 'published', postLink: result.postLink, variant: variant.id };
  } catch (error) {
    if (isConfigurationError(error)) await updateAutomationJob(claimed.id, { status: 'failed', retry_count: 0, next_retry_at: null, last_error: error.message, locked_at: null }); else await markAutomationJobRetry(claimed.id, error.message, isRetryable(error));
    addEvent(claimed, 'error', 'failed', error.message);
    safeNotify({ ownerKey, event: 'post_failed', message: error.message, payload: { rowIndex: row.rowIndex } });
    await updateSheetRow(row.rowIndex, 'Lỗi automation', row.postLink || '', ownerKey, row.videoUrl || undefined, error.message).catch(() => {});
    return { rowIndex: row.rowIndex, status: 'failed', error: error.message };
  }
}

export async function runOwnerAutomation(ownerKey, { force = false } = {}) {
  const campaign = await getAutomationConfig(ownerKey);
  if (!campaign.enabled && !force) return { ownerKey, enabled: false, processed: 0, results: [] };
  let runId = null;
  try {
    const rows = await readSheet(ownerKey);
    const jobs = await Promise.all(rows.map(row => getAutomationJob(ownerKey, row.rowIndex)));
    const candidates = rows.filter((row, index) => eligibleRow(row, jobs[index], campaign.config)).slice(0, campaign.config.maxRowsPerRun);
    runId = crypto.randomUUID();
    await createAutomationRun({ id: runId, ownerKey, totalJobs: candidates.length });
    safeNotify({ ownerKey, event: 'campaign_started', message: `Campaign bắt đầu xử lý ${candidates.length} dòng.`, payload: { totalJobs: candidates.length } });
    const results = [];
    for (const [index, row] of candidates.entries()) { await updateAutomationRun(runId, { current_step: 'processing', completed_jobs: index }); results.push(await processRow({ row, ownerKey, config: campaign.config, runId })); await updateAutomationRun(runId, { completed_jobs: index + 1 }); }
    await updateAutomationRun(runId, { status: 'completed', current_step: 'done', completed_jobs: results.length, finished_at: new Date().toISOString() });
    safeNotify({ ownerKey, event: 'campaign_completed', message: `Campaign hoàn thành ${results.length} dòng.`, payload: { processed: results.length } });
    await setAutomationRunResult(ownerKey, {});
    return { ownerKey, enabled: campaign.enabled, runId, processed: results.length, results };
  } catch (error) {
    if (runId) await updateAutomationRun(runId, { status: 'failed', current_step: 'error', finished_at: new Date().toISOString(), error: error.message });
    safeNotify({ ownerKey, event: 'campaign_failed', message: error.message });
    await setAutomationRunResult(ownerKey, { lastError: error.message });
    return { ownerKey, enabled: campaign.enabled, runId, processed: 0, error: error.message, results: [] };
  }
}

export async function runEnabledAutomations() {
  const results = [];
  for (const ownerKey of await getEnabledAutomationOwners()) {
    if ((await getJsonSetting('safety_controls', {}, ownerKey)).autopilotPaused) {
      results.push({ ownerKey, enabled: true, paused: true, processed: 0, results: [] });
      continue;
    }
    results.push(await runOwnerAutomation(ownerKey));
  }
  return results;
}
