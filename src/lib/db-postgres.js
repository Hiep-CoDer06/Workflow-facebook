import { getPostgresPool } from '@/lib/postgres';

function json(value, fallback = {}) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}

async function rows(text, values = [], client = null) {
  const result = await (client || getPostgresPool()).query(text, values);
  return result.rows;
}

async function one(text, values = [], client = null) {
  return (await rows(text, values, client))[0] || null;
}

async function run(text, values = [], client = null) {
  return (client || getPostgresPool()).query(text, values);
}

async function transaction(callback) {
  const client = await getPostgresPool().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function limitValue(value, fallback, max) {
  return Math.min(max, Math.max(1, Number(value) || fallback));
}

function scopedSettingKey(key, ownerKey = null) {
  return ownerKey ? `${key}::owner::${encodeURIComponent(ownerKey)}` : key;
}

function sortByScheduledTime(left, right) {
  const leftTime = Date.parse(String(left.scheduled_at || '').replace(' ', 'T'));
  const rightTime = Date.parse(String(right.scheduled_at || '').replace(' ', 'T'));
  return (Number.isNaN(leftTime) ? 0 : leftTime) - (Number.isNaN(rightTime) ? 0 : rightTime);
}

export async function getAllPosts(filters = {}) {
  const conditions = [];
  const params = [];
  const add = (condition, value) => { params.push(value); conditions.push(condition.replace('?', `$${params.length}`)); };
  if (filters.ownerKey) add('owner_key = ?', filters.ownerKey);
  if (filters.status && filters.status !== 'all') add('status = ?', filters.status);
  if (filters.platform && filters.platform !== 'all') add('platform = ?', filters.platform);
  if (filters.search) {
    params.push(`%${filters.search}%`);
    const first = `$${params.length}`;
    params.push(`%${filters.search}%`);
    const second = `$${params.length}`;
    conditions.push(`(title ILIKE ${first} OR content ILIKE ${second})`);
  }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  return rows(`SELECT * FROM posts${where} ORDER BY created_at DESC`, params);
}

export async function getPost(id, ownerKey = null) {
  if (ownerKey) return one('SELECT * FROM posts WHERE id = $1 AND owner_key = $2', [id, ownerKey]);
  return one('SELECT * FROM posts WHERE id = $1', [id]);
}

export async function createPost(data) {
  return transaction(async (client) => {
    const result = await one(`
      INSERT INTO posts (owner_key, title, content, media_url, drive_file_id, media_type, platform, status, approval_status, scheduled_at, scheduled_timezone, ai_generated)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [
      data.owner_key || 'local-owner', data.title || '', data.content, data.media_url || null,
      data.drive_file_id || null, data.media_type || 'none', data.platform || 'facebook',
      data.status || 'draft', data.approval_status || 'draft', data.scheduled_at || null,
      data.scheduled_timezone || null, data.ai_generated ? 1 : 0,
    ], client);
    const idempotencyKey = `post-${result.id}`;
    await run('UPDATE posts SET idempotency_key = $1 WHERE id = $2', [idempotencyKey, result.id], client);
    await run('INSERT INTO post_versions (post_id, title, content, reason) VALUES ($1, $2, $3, $4)', [result.id, result.title || '', result.content || '', 'created'], client);
    return { ...result, idempotency_key: idempotencyKey };
  });
}

export async function updatePost(id, data, ownerKey = null) {
  const current = await getPost(id, ownerKey);
  if (!current) return null;
  const allowed = ['title', 'content', 'media_url', 'drive_file_id', 'media_type', 'platform', 'status', 'approval_status', 'scheduled_at', 'scheduled_timezone', 'published_at', 'fb_post_id', 'retry_count', 'next_retry_at', 'last_error', 'idempotency_key'];
  const fields = [];
  const params = [];
  for (const key of allowed) {
    if (data[key] !== undefined) {
      params.push(data[key]);
      fields.push(`${key} = $${params.length}`);
    }
  }
  if (!fields.length) return current;
  if (data.title !== undefined || data.content !== undefined) {
    await savePostVersion(id, { title: data.title !== undefined ? data.title : current.title, content: data.content !== undefined ? data.content : current.content }, data.reason || 'updated');
  }
  fields.push('updated_at = CURRENT_TIMESTAMP');
  params.push(id);
  if (ownerKey) {
    params.push(ownerKey);
    await run(`UPDATE posts SET ${fields.join(', ')} WHERE id = $${params.length - 1} AND owner_key = $${params.length}`, params);
  } else {
    await run(`UPDATE posts SET ${fields.join(', ')} WHERE id = $${params.length}`, params);
  }
  return getPost(id, ownerKey);
}

async function savePostVersion(postId, data, reason = 'manual') {
  await run('INSERT INTO post_versions (post_id, title, content, reason) VALUES ($1, $2, $3, $4)', [postId, data.title || '', data.content || '', reason]);
}

export async function getPostVersions(postId) {
  return rows('SELECT * FROM post_versions WHERE post_id = $1 ORDER BY created_at DESC, id DESC', [postId]);
}

export async function createPublishAttempt({ postId = null, source = 'manual' } = {}) {
  const result = await one("INSERT INTO publish_attempts (post_id, source, status) VALUES ($1, $2, 'started') RETURNING id", [postId, source]);
  return result?.id;
}

export async function finishPublishAttempt(id, { status, fbPostId = null, error = null } = {}) {
  await run('UPDATE publish_attempts SET status = $1, fb_post_id = $2, error = $3, completed_at = CURRENT_TIMESTAMP WHERE id = $4', [status, fbPostId, error, id]);
}

export async function getPublishAttempts(postId) {
  return rows('SELECT * FROM publish_attempts WHERE post_id = $1 ORDER BY started_at DESC, id DESC', [postId]);
}

export async function getSuccessfulPublishAttempt(postId) {
  return one("SELECT * FROM publish_attempts WHERE post_id = $1 AND status = 'success' AND fb_post_id IS NOT NULL ORDER BY completed_at DESC, id DESC LIMIT 1", [postId]);
}

export async function getTemplates() {
  return rows('SELECT * FROM templates ORDER BY updated_at DESC, id DESC');
}

export async function createTemplate({ name, tone = '', content, category = 'general', tags = '' }) {
  return one('INSERT INTO templates (name, tone, content, category, tags) VALUES ($1, $2, $3, $4, $5) RETURNING *', [name, tone, content, category, tags]);
}

export async function deleteTemplate(id) {
  return run('DELETE FROM templates WHERE id = $1', [id]);
}

export async function getSetting(key) {
  const row = await one('SELECT value FROM settings WHERE key = $1', [key]);
  return row?.value || null;
}

export async function setSetting(key, value) {
  await run(`INSERT INTO settings (key, value) VALUES ($1, $2)
    ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value`, [key, value]);
}

export async function getJsonSetting(key, fallback = {}, ownerKey = null) {
  const value = await getSetting(scopedSettingKey(key, ownerKey));
  const legacyValue = !value && ownerKey === 'local-owner' ? await getSetting(key) : value;
  return legacyValue ? json(legacyValue, fallback) : fallback;
}

export async function setJsonSetting(key, value, ownerKey = null) {
  await setSetting(scopedSettingKey(key, ownerKey), JSON.stringify(value));
  return value;
}

export async function getInboxThreads({ status = 'all', search = '' } = {}) {
  const conditions = [];
  const params = [];
  if (status && status !== 'all') { params.push(status); conditions.push(`status = $${params.length}`); }
  if (search) { params.push(`%${search}%`); const first = `$${params.length}`; params.push(`%${search}%`); const second = `$${params.length}`; conditions.push(`(sender_name ILIKE ${first} OR message ILIKE ${second})`); }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  return rows(`SELECT * FROM inbox_threads${where} ORDER BY updated_at DESC, id DESC`, params);
}

export async function createInboxThread({ senderName, message, priority = 'normal', sentiment = 'neutral', externalId = null }) {
  return one('INSERT INTO inbox_threads (external_id, sender_name, message, priority, sentiment) VALUES ($1, $2, $3, $4, $5) RETURNING *', [externalId, senderName, message, priority, sentiment]);
}

export async function upsertInboxThread({ senderName, message, priority = 'normal', sentiment = 'neutral', externalId = null }) {
  if (!externalId) return createInboxThread({ senderName, message, priority, sentiment });
  const existing = await one('SELECT * FROM inbox_threads WHERE external_id = $1 ORDER BY id DESC LIMIT 1', [externalId]);
  if (!existing) return createInboxThread({ senderName, message, priority, sentiment, externalId });
  return one('UPDATE inbox_threads SET sender_name = $1, message = $2, priority = $3, sentiment = $4, updated_at = CURRENT_TIMESTAMP WHERE id = $5 RETURNING *', [senderName, message, priority, sentiment, existing.id]);
}

export async function updateInboxThread(id, data = {}) {
  const current = await one('SELECT * FROM inbox_threads WHERE id = $1', [id]);
  if (!current) return null;
  const fields = [];
  const params = [];
  for (const key of ['status', 'priority', 'sentiment', 'reply']) {
    if (data[key] !== undefined) { params.push(data[key]); fields.push(`${key} = $${params.length}`); }
  }
  if (!fields.length) return current;
  fields.push('updated_at = CURRENT_TIMESTAMP');
  params.push(id);
  return one(`UPDATE inbox_threads SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
}

export async function createFeedback({ email = null, rating = null, message }) {
  return one('INSERT INTO feedback (email, rating, message) VALUES ($1, $2, $3) RETURNING *', [email, rating, message]);
}

const dueCondition = (ownerKey = null) => ({
  sql: `status IN ('scheduled', 'failed')
    AND approval_status = 'approved'
    AND scheduled_at IS NOT NULL
    AND COALESCE(retry_count, 0) < 3
    AND ((COALESCE(next_retry_at, scheduled_at) ~ 'Z$' AND COALESCE(next_retry_at, scheduled_at)::timestamptz <= CURRENT_TIMESTAMP)
      OR (COALESCE(next_retry_at, scheduled_at) !~ 'Z$' AND (COALESCE(next_retry_at, scheduled_at) || ' Asia/Ho_Chi_Minh')::timestamptz <= CURRENT_TIMESTAMP))${ownerKey ? ' AND owner_key = $1' : ''}`,
  params: ownerKey ? [ownerKey] : [],
});

export async function getDuePosts(ownerKey = null) {
  const condition = dueCondition(ownerKey);
  return (await rows(`SELECT * FROM posts WHERE ${condition.sql}`, condition.params)).sort(sortByScheduledTime);
}

export async function claimDuePost(id) {
  const condition = dueCondition();
  const result = await run(`UPDATE posts SET status = 'publishing', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND ${condition.sql} RETURNING id`, [id, ...condition.params]);
  return result.rowCount === 1;
}

export async function markPostRetry(id, errorMessage, { retryable = true } = {}, ownerKey = null) {
  const post = await getPost(id, ownerKey);
  if (!post) return null;
  const retryCount = retryable ? (Number(post.retry_count) || 0) + 1 : 3;
  const exhausted = !retryable || retryCount >= 3;
  const nextRetryAt = exhausted ? null : new Date(Date.now() + Math.min(15, 2 ** retryCount) * 60_000).toISOString();
  return updatePost(id, { status: 'failed', retry_count: retryCount, next_retry_at: nextRetryAt, last_error: errorMessage || 'Không rõ lỗi khi đăng Facebook' }, ownerKey);
}

export async function resetPostRetry(id, ownerKey = null) {
  return updatePost(id, { retry_count: 0, next_retry_at: null, last_error: null }, ownerKey);
}

export async function addAuditLog({ action, entity, entityId = null, actorEmail = null, ownerKey = null, details = null }) {
  await run('INSERT INTO audit_logs (action, entity, entity_id, actor_email, owner_key, details) VALUES ($1, $2, $3, $4, $5, $6)', [action, entity, entityId, actorEmail, ownerKey || actorEmail || 'local-owner', details ? JSON.stringify(details) : null]);
}

export async function getAuditLogs(limit = 100, ownerKey = null) {
  const safeLimit = limitValue(limit, 100, 250);
  return ownerKey
    ? rows('SELECT * FROM audit_logs WHERE owner_key = $1 ORDER BY created_at DESC, id DESC LIMIT $2', [ownerKey, safeLimit])
    : rows('SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT $1', [safeLimit]);
}

export async function deletePost(id, ownerKey = null) {
  return ownerKey ? run('DELETE FROM posts WHERE id = $1 AND owner_key = $2', [id, ownerKey]) : run('DELETE FROM posts WHERE id = $1', [id]);
}

export async function getStats(ownerKey = null) {
  const params = ownerKey ? [ownerKey] : [];
  const where = ownerKey ? 'WHERE owner_key = $1' : '';
  const row = await one(`SELECT
    COUNT(*)::int AS total,
    COUNT(*) FILTER (WHERE status = 'draft')::int AS draft,
    COUNT(*) FILTER (WHERE status = 'scheduled')::int AS scheduled,
    COUNT(*) FILTER (WHERE status = 'published')::int AS published,
    COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
    COUNT(*) FILTER (WHERE approval_status = 'review')::int AS review,
    COUNT(*) FILTER (WHERE ai_generated = 1)::int AS ai_generated,
    COUNT(*) FILTER (WHERE published_at IS NOT NULL AND published_at::timestamptz::date = CURRENT_DATE)::int AS today
    FROM posts ${where}`, params);
  return row;
}

export async function getConnection(ownerKey, provider) {
  const row = await one('SELECT * FROM connections WHERE owner_key = $1 AND provider = $2', [ownerKey, provider]);
  if (!row) return null;
  return { ...row, metadata: json(row.metadata, {}) };
}

export async function getConnectionSummaries(ownerKey) {
  const result = await rows('SELECT provider, status, metadata, created_at, updated_at FROM connections WHERE owner_key = $1 ORDER BY provider', [ownerKey]);
  return result.map(row => ({ ...row, metadata: json(row.metadata, {}) }));
}

export async function upsertConnection({ ownerKey, provider, secretEncrypted = null, metadata = {}, status = 'connected' }) {
  await run(`INSERT INTO connections (owner_key, provider, secret_encrypted, metadata, status)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT(owner_key, provider) DO UPDATE SET
      secret_encrypted = COALESCE(EXCLUDED.secret_encrypted, connections.secret_encrypted), metadata = EXCLUDED.metadata,
      status = EXCLUDED.status, updated_at = CURRENT_TIMESTAMP`, [ownerKey, provider, secretEncrypted, JSON.stringify(metadata || {}), status]);
  return getConnection(ownerKey, provider);
}

export async function deleteConnection(ownerKey, provider) {
  return run('DELETE FROM connections WHERE owner_key = $1 AND provider = $2', [ownerKey, provider]);
}

export async function createOAuthState({ state, provider, ownerKey, expiresAt }) {
  await run('DELETE FROM oauth_states WHERE expires_at <= $1', [new Date().toISOString()]);
  await run('INSERT INTO oauth_states (state, provider, owner_key, expires_at) VALUES ($1, $2, $3, $4)', [state, provider, ownerKey, expiresAt]);
}

export async function consumeOAuthState(state, provider) {
  return transaction(async (client) => {
    const row = await one('SELECT * FROM oauth_states WHERE state = $1 AND provider = $2', [state, provider], client);
    await run('DELETE FROM oauth_states WHERE state = $1', [state], client);
    if (!row || Date.parse(row.expires_at) <= Date.now()) return null;
    return row;
  });
}

const DEFAULT_AUTOMATION_CONFIG = {
  mode: 'approve_first', createVideoIfMissing: true, autoPublish: false, maxRowsPerRun: 3, maxVideosPerDay: 10, maxPostsPerDay: 5,
  minGapMinutes: 30, scheduleStart: '08:00', scheduleEnd: '22:00', timezone: 'Asia/Ho_Chi_Minh', skipWeekends: false,
  qualityGateEnabled: true, qualityThreshold: 70, fallbackMode: 'pause', onlyStatuses: ['chờ đăng', 'pending', 'đã duyệt', 'approved'], requiredTag: '', promptTemplate: '',
  visualStyle: 'clean social reel', brandName: '', brandColors: '', aspectRatio: '9:16', duration: 8, scheduleStrategy: 'fixed', smartScheduleEnabled: false,
  smartWindowMinutes: 60, variantCount: 1, variantStyles: [], remixEnabled: false, remixMode: 'approve_first', remixCount: 3, aiQualityGateEnabled: false, aiQualityThreshold: 70,
};

export async function getAutomationConfig(ownerKey) {
  const row = await one('SELECT * FROM automation_campaigns WHERE owner_key = $1', [ownerKey]);
  const config = json(row?.config, {});
  const merged = { ...DEFAULT_AUTOMATION_CONFIG, ...config };
  if (!config.mode && config.autoPublish !== undefined) merged.mode = config.autoPublish ? 'fully_automatic' : 'approve_first';
  return { ownerKey, enabled: Boolean(row?.enabled), config: merged, lastRunAt: row?.last_run_at || null, lastError: row?.last_error || null };
}

export async function setAutomationConfig(ownerKey, { enabled, ...config }) {
  const current = await getAutomationConfig(ownerKey);
  const nextConfig = { ...current.config, ...config };
  await run(`INSERT INTO automation_campaigns (owner_key, enabled, config, updated_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
    ON CONFLICT(owner_key) DO UPDATE SET enabled = EXCLUDED.enabled, config = EXCLUDED.config, updated_at = CURRENT_TIMESTAMP`, [ownerKey, enabled === undefined ? (current.enabled ? 1 : 0) : (enabled ? 1 : 0), JSON.stringify(nextConfig)]);
  return getAutomationConfig(ownerKey);
}

export async function setAutomationRunResult(ownerKey, { lastError = null } = {}) {
  await run('UPDATE automation_campaigns SET last_run_at = CURRENT_TIMESTAMP, last_error = $1, updated_at = CURRENT_TIMESTAMP WHERE owner_key = $2', [lastError, ownerKey]);
}

export async function getEnabledAutomationOwners() {
  return (await rows('SELECT owner_key FROM automation_campaigns WHERE enabled = 1')).map(row => row.owner_key);
}

export async function getAutomationJob(ownerKey, rowIndex) {
  return one('SELECT * FROM automation_jobs WHERE owner_key = $1 AND row_index = $2', [ownerKey, rowIndex]);
}

export async function claimAutomationJob({ ownerKey, rowIndex, contentHash }) {
  return transaction(async (client) => {
    await run(`INSERT INTO automation_jobs (owner_key, row_index, content_hash) VALUES ($1, $2, $3)
      ON CONFLICT(owner_key, row_index) DO UPDATE SET content_hash = CASE WHEN automation_jobs.status IN ('queued', 'failed') THEN EXCLUDED.content_hash ELSE automation_jobs.content_hash END, updated_at = CURRENT_TIMESTAMP`, [ownerKey, rowIndex, contentHash], client);
    const result = await one(`UPDATE automation_jobs SET status = 'processing', locked_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP, last_error = NULL
      WHERE owner_key = $1 AND row_index = $2 AND content_hash = $3 AND retry_count < 3
      AND (status IN ('queued', 'failed', 'ready', 'review') OR (status IN ('generating', 'processing') AND (locked_at IS NULL OR locked_at::timestamptz <= CURRENT_TIMESTAMP - INTERVAL '10 minutes')))
      AND (next_retry_at IS NULL OR next_retry_at::timestamptz <= CURRENT_TIMESTAMP) RETURNING *`, [ownerKey, rowIndex, contentHash], client);
    return result;
  });
}

export async function updateAutomationJob(id, data = {}) {
  const allowed = ['status', 'content_hash', 'operation_name', 'video_ref', 'video_created_at', 'variant_group', 'variant_id', 'caption_variant', 'ai_score', 'engagement_score', 'engagement_updated_at', 'fb_post_id', 'run_id', 'post_link', 'retry_count', 'next_retry_at', 'last_error', 'locked_at'];
  const fields = [];
  const params = [];
  for (const key of allowed) { if (data[key] !== undefined) { params.push(data[key]); fields.push(`${key} = $${params.length}`); } }
  if (!fields.length) return one('SELECT * FROM automation_jobs WHERE id = $1', [id]);
  fields.push('updated_at = CURRENT_TIMESTAMP');
  params.push(id);
  await run(`UPDATE automation_jobs SET ${fields.join(', ')} WHERE id = $${params.length}`, params);
  return one('SELECT * FROM automation_jobs WHERE id = $1', [id]);
}

export async function markAutomationJobRetry(id, errorMessage, retryable = true) {
  const job = await one('SELECT * FROM automation_jobs WHERE id = $1', [id]);
  if (!job) return null;
  const retryCount = retryable ? (Number(job.retry_count) || 0) + 1 : 3;
  const exhausted = !retryable || retryCount >= 3;
  const nextRetryAt = exhausted ? null : new Date(Date.now() + Math.min(15, 2 ** retryCount) * 60_000).toISOString();
  return updateAutomationJob(id, { status: 'failed', retry_count: retryCount, next_retry_at: nextRetryAt, last_error: errorMessage || 'Automation failed', locked_at: null });
}

export async function getAutomationJobs(ownerKey, limit = 20) {
  return rows('SELECT * FROM automation_jobs WHERE owner_key = $1 ORDER BY updated_at DESC, id DESC LIMIT $2', [ownerKey, limitValue(limit, 20, 100)]);
}

export async function addAutomationEvent({ jobId, step, status = 'info', message = '', details = null }) {
  await run('INSERT INTO automation_job_events (job_id, step, status, message, details) VALUES ($1, $2, $3, $4, $5)', [jobId, step, status, message, details ? JSON.stringify(details) : null]);
}

export async function getAutomationEvents(jobId) {
  return (await rows('SELECT * FROM automation_job_events WHERE job_id = $1 ORDER BY created_at ASC, id ASC', [jobId])).map(event => ({ ...event, details: json(event.details, null) }));
}

export async function getAutomationUsage(ownerKey) {
  const row = await one(`SELECT
    COUNT(*) FILTER (WHERE video_created_at IS NOT NULL AND video_created_at::timestamptz::date = CURRENT_DATE)::int AS "videosToday",
    COUNT(*) FILTER (WHERE video_created_at IS NOT NULL AND date_trunc('month', video_created_at::timestamptz) = date_trunc('month', CURRENT_TIMESTAMP))::int AS "videosThisMonth",
    COUNT(*) FILTER (WHERE status = 'published' AND updated_at::timestamptz::date = CURRENT_DATE)::int AS "publishedToday",
    MAX(updated_at) FILTER (WHERE status = 'published') AS "lastPublished"
    FROM automation_jobs WHERE owner_key = $1`, [ownerKey]);
  return row;
}

export async function createAutomationRun({ id, ownerKey, totalJobs = 0 }) {
  return one('INSERT INTO automation_runs (id, owner_key, total_jobs) VALUES ($1, $2, $3) RETURNING *', [id, ownerKey, totalJobs]);
}

export async function updateAutomationRun(id, data = {}) {
  const allowed = ['status', 'total_jobs', 'completed_jobs', 'current_step', 'finished_at', 'error'];
  const fields = [];
  const params = [];
  for (const key of allowed) { if (data[key] !== undefined) { params.push(data[key]); fields.push(`${key} = $${params.length}`); } }
  if (!fields.length) return one('SELECT * FROM automation_runs WHERE id = $1', [id]);
  params.push(id);
  await run(`UPDATE automation_runs SET ${fields.join(', ')} WHERE id = $${params.length}`, params);
  return one('SELECT * FROM automation_runs WHERE id = $1', [id]);
}

export async function getAutomationRuns(ownerKey, limit = 20) {
  return rows('SELECT * FROM automation_runs WHERE owner_key = $1 ORDER BY started_at DESC LIMIT $2', [ownerKey, limitValue(limit, 20, 100)]);
}

export async function getOptimalSlots(ownerKey, limit = 21) {
  return rows('SELECT * FROM optimal_slots WHERE owner_key = $1 ORDER BY weekday ASC, score DESC LIMIT $2', [ownerKey, limitValue(limit, 21, 100)]);
}

export async function replaceOptimalSlots(ownerKey, slots = []) {
  return transaction(async (client) => {
    for (const slot of (Array.isArray(slots) ? slots.slice(0, 168) : [])) {
      await run(`INSERT INTO optimal_slots (owner_key, weekday, hour, score, sample_size, source, analyzed_at) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
        ON CONFLICT(owner_key, weekday, hour) DO UPDATE SET score = EXCLUDED.score, sample_size = EXCLUDED.sample_size, source = EXCLUDED.source, analyzed_at = CURRENT_TIMESTAMP`, [ownerKey, slot.weekday, slot.hour, slot.score, slot.sampleSize || 0, slot.source || 'facebook_insights'], client);
    }
    return rows('SELECT * FROM optimal_slots WHERE owner_key = $1 ORDER BY weekday ASC, score DESC LIMIT 168', [ownerKey], client);
  });
}

export async function getAIScore(ownerKey, contentHash) {
  const row = await one('SELECT * FROM ai_content_scores WHERE owner_key = $1 AND content_hash = $2', [ownerKey, contentHash]);
  return row ? { ...row, score: json(row.score_json, null) } : null;
}

export async function saveAIScore({ ownerKey, contentHash, score, model = 'gpt-4o-mini' }) {
  await run(`INSERT INTO ai_content_scores (owner_key, content_hash, score_json, model, updated_at) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
    ON CONFLICT(owner_key, content_hash) DO UPDATE SET score_json = EXCLUDED.score_json, model = EXCLUDED.model, updated_at = CURRENT_TIMESTAMP`, [ownerKey, contentHash, JSON.stringify(score), model]);
  return getAIScore(ownerKey, contentHash);
}

export async function getCampaignTemplates(ownerKey) {
  return (await rows('SELECT * FROM campaign_templates WHERE owner_key = $1 ORDER BY updated_at DESC, id DESC', [ownerKey])).map(item => ({ ...item, config: json(item.config_json, {}) }));
}

export async function saveCampaignTemplate({ ownerKey, name, config }) {
  await run(`INSERT INTO campaign_templates (owner_key, name, config_json, updated_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
    ON CONFLICT(owner_key, name) DO UPDATE SET config_json = EXCLUDED.config_json, updated_at = CURRENT_TIMESTAMP`, [ownerKey, name, JSON.stringify(config || {})]);
  return (await getCampaignTemplates(ownerKey)).find(item => item.name === name) || null;
}

export async function deleteCampaignTemplate(ownerKey, id) {
  return run('DELETE FROM campaign_templates WHERE owner_key = $1 AND id = $2', [ownerKey, id]);
}

export async function upsertNotificationChannel({ ownerKey, provider, secretEncrypted, metadata = {}, enabled = true }) {
  await run(`INSERT INTO notification_channels (owner_key, provider, secret_encrypted, metadata, enabled, updated_at) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
    ON CONFLICT(owner_key, provider) DO UPDATE SET secret_encrypted = EXCLUDED.secret_encrypted, metadata = EXCLUDED.metadata, enabled = EXCLUDED.enabled, updated_at = CURRENT_TIMESTAMP`, [ownerKey, provider, secretEncrypted || null, JSON.stringify(metadata), enabled ? 1 : 0]);
  const row = await one('SELECT id, owner_key, provider, metadata, enabled, created_at, updated_at FROM notification_channels WHERE owner_key = $1 AND provider = $2', [ownerKey, provider]);
  return row ? { ...row, metadata: json(row.metadata, {}) } : null;
}

export async function getNotificationChannels(ownerKey) {
  return (await rows('SELECT id, owner_key, provider, metadata, enabled, created_at, updated_at FROM notification_channels WHERE owner_key = $1 ORDER BY provider', [ownerKey])).map(item => ({ ...item, metadata: json(item.metadata, {}) }));
}

export async function getNotificationChannel(ownerKey, provider) {
  const row = await one('SELECT * FROM notification_channels WHERE owner_key = $1 AND provider = $2 AND enabled = 1', [ownerKey, provider]);
  return row ? { ...row, metadata: json(row.metadata, {}) } : null;
}

export async function deleteNotificationChannel(ownerKey, provider) {
  return run('DELETE FROM notification_channels WHERE owner_key = $1 AND provider = $2', [ownerKey, provider]);
}

export async function addNotificationLog({ ownerKey, provider, event, status = 'pending', payload = null, response = null, error = null }) {
  const result = await one('INSERT INTO notification_log (owner_key, provider, event, status, payload, response, error) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id', [ownerKey, provider, event, status, payload ? JSON.stringify(payload) : null, response ? JSON.stringify(response) : null, error]);
  return result?.id;
}

export async function getNotificationLogs(ownerKey, limit = 50) {
  return rows('SELECT * FROM notification_log WHERE owner_key = $1 ORDER BY created_at DESC, id DESC LIMIT $2', [ownerKey, limitValue(limit, 50, 100)]);
}

export async function getVideoProjects(ownerKey, limit = 50) {
  return (await rows('SELECT * FROM video_projects WHERE owner_key = $1 ORDER BY updated_at DESC, id DESC LIMIT $2', [ownerKey, limitValue(limit, 50, 100)])).map(parseVideoProject);
}

export async function getVideoProject(id, ownerKey) {
  const project = await one('SELECT * FROM video_projects WHERE id = $1 AND owner_key = $2', [Number(id), ownerKey]);
  return project ? parseVideoProject(project) : null;
}

export async function createVideoProject({ ownerKey, name, sourceFileId = null, sourceFileName = null, sourceMimeType = null, settings = {}, brief = {}, status = 'draft' }) {
  const project = await one(`
    INSERT INTO video_projects (owner_key, name, source_file_id, source_file_name, source_mime_type, settings_json, brief_json, status)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *
  `, [ownerKey, name, sourceFileId, sourceFileName, sourceMimeType, JSON.stringify(settings || {}), JSON.stringify(brief || {}), status]);
  return project ? parseVideoProject(project) : null;
}

export async function updateVideoProject(id, ownerKey, data = {}) {
  const current = await getVideoProject(id, ownerKey);
  if (!current) return null;
  const allowed = [
    ['name', data.name], ['source_file_id', data.sourceFileId], ['source_file_name', data.sourceFileName],
    ['source_mime_type', data.sourceMimeType], ['status', data.status],
  ];
  const fields = [];
  const params = [];
  for (const [column, value] of allowed) {
    if (value !== undefined) { params.push(value); fields.push(`${column} = $${params.length}`); }
  }
  if (data.settings !== undefined) { params.push(JSON.stringify(data.settings || {})); fields.push(`settings_json = $${params.length}`); }
  if (data.brief !== undefined) { params.push(JSON.stringify(data.brief || {})); fields.push(`brief_json = $${params.length}`); }
  if (!fields.length) return current;
  fields.push('updated_at = CURRENT_TIMESTAMP');
  params.push(Number(id), ownerKey);
  const result = await one(`UPDATE video_projects SET ${fields.join(', ')} WHERE id = $${params.length - 1} AND owner_key = $${params.length} RETURNING *`, params);
  return result ? parseVideoProject(result) : null;
}

export async function deleteVideoProject(id, ownerKey) {
  return run('DELETE FROM video_projects WHERE id = $1 AND owner_key = $2', [Number(id), ownerKey]);
}

export async function getAccountByEmail(email) {
  return one('SELECT id, email, password_hash, display_name, role, status, created_at, updated_at FROM accounts WHERE email = $1', [String(email || '').trim().toLowerCase()]);
}

export async function createAccount({ email, passwordHash, displayName = '', role = 'owner' }) {
  return one(`
    INSERT INTO accounts (email, password_hash, display_name, role, status)
    VALUES ($1, $2, $3, $4, 'active')
    RETURNING id, email, password_hash, display_name, role, status, created_at, updated_at
  `, [String(email).trim().toLowerCase(), passwordHash, String(displayName || '').trim(), role]);
}

const accountSummaryColumns = 'id, email, display_name, role, status, created_at, updated_at';

// These helpers intentionally never select password_hash. They are used only by
// the platform-admin console and keep credential material out of API responses.
export async function getAccounts(limit = 100) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
  return rows(`SELECT ${accountSummaryColumns} FROM accounts ORDER BY created_at DESC, id DESC LIMIT $1`, [safeLimit]);
}

export async function getAccountSummaryById(id) {
  return one(`SELECT ${accountSummaryColumns} FROM accounts WHERE id = $1`, [Number(id)]);
}

export async function updateAccountStatus(id, status) {
  return one(`UPDATE accounts SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING ${accountSummaryColumns}`, [status, Number(id)]);
}

export async function resetAccountPassword(id, passwordHash) {
  return one(`UPDATE accounts SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING ${accountSummaryColumns}`, [passwordHash, Number(id)]);
}

export async function getAdminAccountCount() {
  const result = await one("SELECT COUNT(*)::int AS count FROM accounts WHERE role = 'admin'");
  return result?.count || 0;
}

export async function updateAccountRole(id, role) {
  return one(`UPDATE accounts SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING ${accountSummaryColumns}`, [role, Number(id)]);
}

export async function updateAccountProfile(id, displayName) {
  return one(`UPDATE accounts SET display_name = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING ${accountSummaryColumns}`, [String(displayName || '').trim(), Number(id)]);
}

function parseVideoProject(project) {
  const parse = value => { try { return JSON.parse(value || '{}'); } catch { return {}; } };
  return { ...project, settings: parse(project.settings_json), brief: parse(project.brief_json) };
}
