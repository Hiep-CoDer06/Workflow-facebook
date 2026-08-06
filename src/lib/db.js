import Database from 'better-sqlite3';
import path from 'path';
import { assertDatabaseReady } from '@/lib/runtime';

let db;

function getDb() {
  if (!db) {
    assertDatabaseReady();
    const dbPath = path.join(process.cwd(), 'data.db');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initDb(db);
  }
  return db;
}

function initDb(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      media_url TEXT,
      drive_file_id TEXT,
      media_type TEXT DEFAULT 'none',
      platform TEXT DEFAULT 'facebook',
      status TEXT DEFAULT 'draft',
      approval_status TEXT DEFAULT 'draft',
      scheduled_at TEXT,
      scheduled_timezone TEXT,
      published_at TEXT,
      fb_post_id TEXT,
      ai_generated INTEGER DEFAULT 0,
      retry_count INTEGER DEFAULT 0,
      next_retry_at TEXT,
      last_error TEXT,
      idempotency_key TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      provider TEXT NOT NULL,
      secret_encrypted TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(owner_key, provider)
    );

    CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      owner_key TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS automation_campaigns (
      owner_key TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      config TEXT NOT NULL DEFAULT '{}',
      last_run_at TEXT,
      last_error TEXT,
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS automation_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      row_index INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      content_hash TEXT NOT NULL,
      operation_name TEXT,
      video_ref TEXT,
      video_created_at TEXT,
      variant_group TEXT,
      variant_id TEXT,
      caption_variant TEXT,
      ai_score REAL,
      engagement_score REAL,
      engagement_updated_at TEXT,
      fb_post_id TEXT,
      run_id TEXT,
      post_link TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      next_retry_at TEXT,
      last_error TEXT,
      locked_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(owner_key, row_index)
    );

    CREATE TABLE IF NOT EXISTS automation_job_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL,
      step TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'info',
      message TEXT,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (job_id) REFERENCES automation_jobs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS automation_runs (
      id TEXT PRIMARY KEY,
      owner_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      total_jobs INTEGER NOT NULL DEFAULT 0,
      completed_jobs INTEGER NOT NULL DEFAULT 0,
      current_step TEXT,
      started_at TEXT DEFAULT (datetime('now','localtime')),
      finished_at TEXT,
      error TEXT
    );

    CREATE TABLE IF NOT EXISTS optimal_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      weekday INTEGER NOT NULL,
      hour INTEGER NOT NULL,
      score REAL NOT NULL DEFAULT 0,
      sample_size INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'facebook_insights',
      analyzed_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(owner_key, weekday, hour)
    );

    CREATE TABLE IF NOT EXISTS ai_content_scores (
      owner_key TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      score_json TEXT NOT NULL,
      model TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      PRIMARY KEY(owner_key, content_hash)
    );

    CREATE TABLE IF NOT EXISTS notification_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      provider TEXT NOT NULL,
      secret_encrypted TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(owner_key, provider)
    );

    CREATE TABLE IF NOT EXISTS notification_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      provider TEXT NOT NULL,
      event TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      payload TEXT,
      response TEXT,
      error TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS campaign_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      name TEXT NOT NULL,
      config_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(owner_key, name)
    );

    CREATE TABLE IF NOT EXISTS post_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      reason TEXT DEFAULT 'manual',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS publish_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER,
      source TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL DEFAULT 'started',
      fb_post_id TEXT,
      error TEXT,
      started_at TEXT DEFAULT (datetime('now','localtime')),
      completed_at TEXT,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      tone TEXT DEFAULT '',
      content TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      tags TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS inbox_threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT,
      sender_name TEXT NOT NULL,
      sender_avatar TEXT,
      message TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      priority TEXT DEFAULT 'normal',
      sentiment TEXT DEFAULT 'neutral',
      reply TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT,
      actor_email TEXT,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT,
      rating INTEGER,
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS video_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      name TEXT NOT NULL,
      source_file_id TEXT,
      source_file_name TEXT,
      source_mime_type TEXT,
      settings_json TEXT NOT NULL DEFAULT '{}',
      brief_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'user',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);

  // Migrate databases created by v1/v2 without breaking existing local data.
  const columns = db.prepare('PRAGMA table_info(posts)').all().map(column => column.name);
  if (!columns.includes('drive_file_id')) {
    db.exec('ALTER TABLE posts ADD COLUMN drive_file_id TEXT');
  }
  if (!columns.includes('approval_status')) {
    db.exec("ALTER TABLE posts ADD COLUMN approval_status TEXT DEFAULT 'draft'");
  }
  for (const column of [
    ['owner_key', "TEXT DEFAULT 'local-owner'"],
    ['scheduled_timezone', 'TEXT'],
    ['retry_count', 'INTEGER DEFAULT 0'],
    ['next_retry_at', 'TEXT'],
    ['last_error', 'TEXT'],
    ['idempotency_key', 'TEXT'],
  ]) {
    if (!columns.includes(column[0])) db.exec(`ALTER TABLE posts ADD COLUMN ${column[0]} ${column[1]}`);
  }
  db.prepare('UPDATE posts SET owner_key = ? WHERE owner_key IS NULL OR owner_key = \'\'').run(process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner');
  const automationJobColumns = db.prepare('PRAGMA table_info(automation_jobs)').all().map(column => column.name);
  for (const [name, type] of [
    ['video_created_at', 'TEXT'],
    ['variant_group', 'TEXT'],
    ['variant_id', 'TEXT'],
    ['caption_variant', 'TEXT'],
    ['ai_score', 'REAL'],
    ['engagement_score', 'REAL'],
    ['engagement_updated_at', 'TEXT'],
    ['fb_post_id', 'TEXT'],
    ['run_id', 'TEXT'],
  ]) {
    if (!automationJobColumns.includes(name)) db.exec(`ALTER TABLE automation_jobs ADD COLUMN ${name} ${type}`);
  }
  const auditColumns = db.prepare('PRAGMA table_info(audit_logs)').all().map(column => column.name);
  if (!auditColumns.includes('owner_key')) db.exec("ALTER TABLE audit_logs ADD COLUMN owner_key TEXT DEFAULT 'local-owner'");
  db.exec("UPDATE posts SET idempotency_key = 'post-' || id WHERE idempotency_key IS NULL");
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_posts_idempotency_key ON posts(idempotency_key) WHERE idempotency_key IS NOT NULL');
  db.exec('CREATE INDEX IF NOT EXISTS idx_posts_scheduler_due ON posts(status, approval_status, scheduled_at, next_retry_at)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_automation_jobs_owner_status ON automation_jobs(owner_key, status, updated_at DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_automation_events_job_created ON automation_job_events(job_id, created_at ASC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_optimal_slots_owner_day ON optimal_slots(owner_key, weekday, score DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_video_projects_owner_updated ON video_projects(owner_key, updated_at DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email)');

  const templateColumns = db.prepare('PRAGMA table_info(templates)').all().map(column => column.name);
  if (!templateColumns.includes('category')) db.exec("ALTER TABLE templates ADD COLUMN category TEXT DEFAULT 'general'");
  if (!templateColumns.includes('tags')) db.exec("ALTER TABLE templates ADD COLUMN tags TEXT DEFAULT ''");

  const versionCount = db.prepare('SELECT COUNT(*) as count FROM post_versions').get().count;
  if (versionCount === 0) {
    db.exec(`
      INSERT INTO post_versions (post_id, title, content, reason)
      SELECT id, title, content, 'imported' FROM posts
    `);
  }
}

export function getAllPosts(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM posts';
  const conditions = [];
  const params = [];

  if (filters.ownerKey) {
    conditions.push('owner_key = ?');
    params.push(filters.ownerKey);
  }

  if (filters.status && filters.status !== 'all') {
    conditions.push('status = ?');
    params.push(filters.status);
  }
  if (filters.platform && filters.platform !== 'all') {
    conditions.push('platform = ?');
    params.push(filters.platform);
  }
  if (filters.search) {
    conditions.push('(title LIKE ? OR content LIKE ?)');
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }
  query += ' ORDER BY created_at DESC';

  return db.prepare(query).all(...params);
}

export function getPost(id, ownerKey = null) {
  if (ownerKey) return getDb().prepare('SELECT * FROM posts WHERE id = ? AND owner_key = ?').get(id, ownerKey);
  return getDb().prepare('SELECT * FROM posts WHERE id = ?').get(id);
}

export function createPost(data) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO posts (owner_key, title, content, media_url, drive_file_id, media_type, platform, status, approval_status, scheduled_at, scheduled_timezone, ai_generated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.owner_key || 'local-owner',
    data.title || '',
    data.content,
    data.media_url || null,
    data.drive_file_id || null,
    data.media_type || 'none',
    data.platform || 'facebook',
    data.status || 'draft',
    data.approval_status || 'draft',
    data.scheduled_at || null,
    data.scheduled_timezone || null,
    data.ai_generated ? 1 : 0
  );
  const post = getPost(result.lastInsertRowid);
  getDb().prepare('UPDATE posts SET idempotency_key = ? WHERE id = ?').run(`post-${post.id}`, post.id);
  post.idempotency_key = `post-${post.id}`;
  savePostVersion(post.id, post, 'created');
  return post;
}

export function updatePost(id, data, ownerKey = null) {
  const db = getDb();
  const current = getPost(id, ownerKey);
  if (!current) return null;
  const fields = [];
  const params = [];

  for (const [key, value] of Object.entries(data)) {
    if (['title', 'content', 'media_url', 'drive_file_id', 'media_type', 'platform', 'status', 'approval_status', 'scheduled_at', 'scheduled_timezone', 'published_at', 'fb_post_id', 'retry_count', 'next_retry_at', 'last_error', 'idempotency_key'].includes(key)) {
      fields.push(`${key} = ?`);
      params.push(value);
    }
  }

  if (fields.length === 0) return current;

  if (data.title !== undefined || data.content !== undefined) {
    savePostVersion(id, {
      title: data.title !== undefined ? data.title : current.title,
      content: data.content !== undefined ? data.content : current.content,
    }, data.reason || 'updated');
  }

  fields.push("updated_at = datetime('now','localtime')");
  params.push(id);

  db.prepare(`UPDATE posts SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  return getPost(id, ownerKey);
}

function savePostVersion(postId, data, reason = 'manual') {
  getDb().prepare(`
    INSERT INTO post_versions (post_id, title, content, reason)
    VALUES (?, ?, ?, ?)
  `).run(postId, data.title || '', data.content || '', reason);
}

export function getPostVersions(postId) {
  return getDb().prepare(`
    SELECT * FROM post_versions WHERE post_id = ? ORDER BY created_at DESC, id DESC
  `).all(postId);
}

export function createPublishAttempt({ postId = null, source = 'manual' } = {}) {
  const result = getDb().prepare(`
    INSERT INTO publish_attempts (post_id, source, status) VALUES (?, ?, 'started')
  `).run(postId, source);
  return result.lastInsertRowid;
}

export function finishPublishAttempt(id, { status, fbPostId = null, error = null } = {}) {
  getDb().prepare(`
    UPDATE publish_attempts
    SET status = ?, fb_post_id = ?, error = ?, completed_at = datetime('now','localtime')
    WHERE id = ?
  `).run(status, fbPostId, error, id);
}

export function getPublishAttempts(postId) {
  return getDb().prepare(`
    SELECT * FROM publish_attempts WHERE post_id = ? ORDER BY started_at DESC, id DESC
  `).all(postId);
}

export function getSuccessfulPublishAttempt(postId) {
  return getDb().prepare(`
    SELECT * FROM publish_attempts
    WHERE post_id = ? AND status = 'success' AND fb_post_id IS NOT NULL
    ORDER BY completed_at DESC, id DESC LIMIT 1
  `).get(postId);
}

export function getTemplates() {
  return getDb().prepare('SELECT * FROM templates ORDER BY updated_at DESC, id DESC').all();
}

export function createTemplate({ name, tone = '', content, category = 'general', tags = '' }) {
  const result = getDb().prepare(`
    INSERT INTO templates (name, tone, content, category, tags) VALUES (?, ?, ?, ?, ?)
  `).run(name, tone, content, category, tags);
  return getDb().prepare('SELECT * FROM templates WHERE id = ?').get(result.lastInsertRowid);
}

export function deleteTemplate(id) {
  return getDb().prepare('DELETE FROM templates WHERE id = ?').run(id);
}

function getScopedSettingKey(key, ownerKey = null) {
  return ownerKey ? `${key}::owner::${encodeURIComponent(ownerKey)}` : key;
}

export function getJsonSetting(key, fallback = {}, ownerKey = null) {
  const value = getSetting(getScopedSettingKey(key, ownerKey));
  const legacyValue = !value && ownerKey === 'local-owner' ? getSetting(key) : value;
  if (!legacyValue) return fallback;
  try {
    return JSON.parse(legacyValue);
  } catch {
    return fallback;
  }
}

export function setJsonSetting(key, value, ownerKey = null) {
  setSetting(getScopedSettingKey(key, ownerKey), JSON.stringify(value));
  return value;
}

export function getInboxThreads({ status = 'all', search = '' } = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];
  if (status && status !== 'all') {
    conditions.push('status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(sender_name LIKE ? OR message LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM inbox_threads${where} ORDER BY updated_at DESC, id DESC`).all(...params);
}

export function createInboxThread({ senderName, message, priority = 'normal', sentiment = 'neutral', externalId = null }) {
  const result = getDb().prepare(`
    INSERT INTO inbox_threads (external_id, sender_name, message, priority, sentiment)
    VALUES (?, ?, ?, ?, ?)
  `).run(externalId, senderName, message, priority, sentiment);
  return getDb().prepare('SELECT * FROM inbox_threads WHERE id = ?').get(result.lastInsertRowid);
}

export function upsertInboxThread({ senderName, message, priority = 'normal', sentiment = 'neutral', externalId = null }) {
  if (!externalId) return createInboxThread({ senderName, message, priority, sentiment });
  const existing = getDb().prepare('SELECT * FROM inbox_threads WHERE external_id = ? ORDER BY id DESC LIMIT 1').get(externalId);
  if (!existing) return createInboxThread({ senderName, message, priority, sentiment, externalId });
  getDb().prepare("UPDATE inbox_threads SET sender_name = ?, message = ?, priority = ?, sentiment = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(senderName, message, priority, sentiment, existing.id);
  return getDb().prepare('SELECT * FROM inbox_threads WHERE id = ?').get(existing.id);
}

export function updateInboxThread(id, data = {}) {
  const current = getDb().prepare('SELECT * FROM inbox_threads WHERE id = ?').get(id);
  if (!current) return null;
  const fields = [];
  const params = [];
  for (const key of ['status', 'priority', 'sentiment', 'reply']) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      params.push(data[key]);
    }
  }
  if (!fields.length) return current;
  fields.push("updated_at = datetime('now','localtime')");
  params.push(id);
  getDb().prepare(`UPDATE inbox_threads SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  return getDb().prepare('SELECT * FROM inbox_threads WHERE id = ?').get(id);
}

export function createFeedback({ email = null, rating = null, message }) {
  const result = getDb().prepare('INSERT INTO feedback (email, rating, message) VALUES (?, ?, ?)').run(email, rating, message);
  return getDb().prepare('SELECT * FROM feedback WHERE id = ?').get(result.lastInsertRowid);
}

export function getDuePosts(ownerKey = null) {
  const ownerClause = ownerKey ? ' AND owner_key = ?' : '';
  const params = ownerKey ? [ownerKey] : [];
  return getDb().prepare(`
    SELECT * FROM posts
    WHERE status IN ('scheduled', 'failed')
      AND approval_status = 'approved'
      ${ownerClause}
      AND scheduled_at IS NOT NULL
      AND COALESCE(retry_count, 0) < 3
      AND (
        (COALESCE(next_retry_at, scheduled_at) LIKE '%Z' AND datetime(replace(COALESCE(next_retry_at, scheduled_at), 'T', ' ')) <= datetime('now'))
        OR
        (COALESCE(next_retry_at, scheduled_at) NOT LIKE '%Z' AND datetime(replace(COALESCE(next_retry_at, scheduled_at), 'T', ' ')) <= datetime('now', 'localtime'))
      )
  `).all(...params).sort((left, right) => {
    const leftTime = Date.parse(String(left.scheduled_at).includes('T') ? left.scheduled_at : left.scheduled_at.replace(' ', 'T'));
    const rightTime = Date.parse(String(right.scheduled_at).includes('T') ? right.scheduled_at : right.scheduled_at.replace(' ', 'T'));
    return (Number.isNaN(leftTime) ? 0 : leftTime) - (Number.isNaN(rightTime) ? 0 : rightTime);
  });
}

export function claimDuePost(id) {
  const result = getDb().prepare(`
    UPDATE posts
    SET status = 'publishing', updated_at = datetime('now','localtime')
    WHERE id = ?
      AND status IN ('scheduled', 'failed')
      AND approval_status = 'approved'
      AND scheduled_at IS NOT NULL
      AND COALESCE(retry_count, 0) < 3
      AND (
        (COALESCE(next_retry_at, scheduled_at) LIKE '%Z' AND datetime(replace(COALESCE(next_retry_at, scheduled_at), 'T', ' ')) <= datetime('now'))
        OR
        (COALESCE(next_retry_at, scheduled_at) NOT LIKE '%Z' AND datetime(replace(COALESCE(next_retry_at, scheduled_at), 'T', ' ')) <= datetime('now','localtime'))
      )
  `).run(id);
  return result.changes === 1;
}

export function markPostRetry(id, errorMessage, { retryable = true } = {}, ownerKey = null) {
  const post = getPost(id, ownerKey);
  if (!post) return null;
  const retryCount = retryable ? (post.retry_count || 0) + 1 : 3;
  const exhausted = !retryable || retryCount >= 3;
  const delayMinutes = Math.min(15, 2 ** retryCount);
  const nextRetryAt = exhausted ? null : new Date(Date.now() + delayMinutes * 60_000).toISOString();
  return updatePost(id, {
    status: 'failed',
    retry_count: retryCount,
    next_retry_at: nextRetryAt,
    last_error: errorMessage || 'Không rõ lỗi khi đăng Facebook',
  }, ownerKey);
}

export function resetPostRetry(id, ownerKey = null) {
  return updatePost(id, { retry_count: 0, next_retry_at: null, last_error: null }, ownerKey);
}

export function addAuditLog({ action, entity, entityId = null, actorEmail = null, ownerKey = null, details = null }) {
  getDb().prepare(`
    INSERT INTO audit_logs (action, entity, entity_id, actor_email, owner_key, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(action, entity, entityId, actorEmail, ownerKey || actorEmail || 'local-owner', details ? JSON.stringify(details) : null);
}

export function getAuditLogs(limit = 100, ownerKey = null) {
  const safeLimit = Math.min(250, Math.max(1, Number(limit) || 100));
  if (ownerKey) return getDb().prepare('SELECT * FROM audit_logs WHERE owner_key = ? ORDER BY created_at DESC, id DESC LIMIT ?').all(ownerKey, safeLimit);
  return getDb().prepare('SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT ?').all(safeLimit);
}

export function deletePost(id, ownerKey = null) {
  if (ownerKey) return getDb().prepare('DELETE FROM posts WHERE id = ? AND owner_key = ?').run(id, ownerKey);
  return getDb().prepare('DELETE FROM posts WHERE id = ?').run(id);
}

export function getStats(ownerKey = null) {
  const db = getDb();
  const count = query => ownerKey ? db.prepare(`${query}${query.includes(' WHERE ') ? ' AND' : ' WHERE'} owner_key = ?`).get(ownerKey).count : db.prepare(query).get().count;
  return {
    total: count('SELECT COUNT(*) as count FROM posts'),
    draft: count("SELECT COUNT(*) as count FROM posts WHERE status = 'draft'"),
    scheduled: count("SELECT COUNT(*) as count FROM posts WHERE status = 'scheduled'"),
    published: count("SELECT COUNT(*) as count FROM posts WHERE status = 'published'"),
    failed: count("SELECT COUNT(*) as count FROM posts WHERE status = 'failed'"),
    review: count("SELECT COUNT(*) as count FROM posts WHERE approval_status = 'review'"),
    ai_generated: count('SELECT COUNT(*) as count FROM posts WHERE ai_generated = 1'),
    today: count("SELECT COUNT(*) as count FROM posts WHERE date(published_at) = date('now','localtime')"),
  };
}

export function getSetting(key) {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

export function setSetting(key, value) {
  getDb().prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getConnection(ownerKey, provider) {
  const row = getDb().prepare('SELECT * FROM connections WHERE owner_key = ? AND provider = ?').get(ownerKey, provider);
  if (!row) return null;
  let metadata = {};
  try { metadata = JSON.parse(row.metadata || '{}'); } catch { metadata = {}; }
  return { ...row, metadata };
}

export function getConnectionSummaries(ownerKey) {
  return getDb().prepare(`
    SELECT provider, status, metadata, created_at, updated_at
    FROM connections WHERE owner_key = ? ORDER BY provider
  `).all(ownerKey).map(row => {
    let metadata = {};
    try { metadata = JSON.parse(row.metadata || '{}'); } catch { metadata = {}; }
    return { ...row, metadata };
  });
}

export function upsertConnection({ ownerKey, provider, secretEncrypted = null, metadata = {}, status = 'connected' }) {
  getDb().prepare(`
    INSERT INTO connections (owner_key, provider, secret_encrypted, metadata, status)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(owner_key, provider) DO UPDATE SET
      secret_encrypted = COALESCE(excluded.secret_encrypted, connections.secret_encrypted),
      metadata = excluded.metadata,
      status = excluded.status,
      updated_at = datetime('now','localtime')
  `).run(ownerKey, provider, secretEncrypted, JSON.stringify(metadata || {}), status);
  return getConnection(ownerKey, provider);
}

export function deleteConnection(ownerKey, provider) {
  return getDb().prepare('DELETE FROM connections WHERE owner_key = ? AND provider = ?').run(ownerKey, provider);
}

export function createOAuthState({ state, provider, ownerKey, expiresAt }) {
  getDb().prepare('DELETE FROM oauth_states WHERE expires_at <= ?').run(new Date().toISOString());
  getDb().prepare('INSERT INTO oauth_states (state, provider, owner_key, expires_at) VALUES (?, ?, ?, ?)').run(state, provider, ownerKey, expiresAt);
}

export function consumeOAuthState(state, provider) {
  const row = getDb().prepare('SELECT * FROM oauth_states WHERE state = ? AND provider = ?').get(state, provider);
  getDb().prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  if (!row || Date.parse(row.expires_at) <= Date.now()) return null;
  return row;
}

const DEFAULT_AUTOMATION_CONFIG = {
  mode: 'approve_first',
  createVideoIfMissing: true,
  autoPublish: false,
  maxRowsPerRun: 3,
  maxVideosPerDay: 10,
  maxPostsPerDay: 5,
  minGapMinutes: 30,
  scheduleStart: '08:00',
  scheduleEnd: '22:00',
  timezone: 'Asia/Ho_Chi_Minh',
  skipWeekends: false,
  qualityGateEnabled: true,
  qualityThreshold: 70,
  fallbackMode: 'pause',
  onlyStatuses: ['chờ đăng', 'pending', 'đã duyệt', 'approved'],
  requiredTag: '',
  promptTemplate: '',
  visualStyle: 'clean social reel',
  brandName: '',
  brandColors: '',
  aspectRatio: '9:16',
  duration: 8,
  scheduleStrategy: 'fixed',
  smartScheduleEnabled: false,
  smartWindowMinutes: 60,
  variantCount: 1,
  variantStyles: [],
  remixEnabled: false,
  remixMode: 'approve_first',
  remixCount: 3,
  aiQualityGateEnabled: false,
  aiQualityThreshold: 70,
};

export function getAutomationConfig(ownerKey) {
  const row = getDb().prepare('SELECT * FROM automation_campaigns WHERE owner_key = ?').get(ownerKey);
  let config = {};
  try { config = JSON.parse(row?.config || '{}'); } catch { config = {}; }
  const merged = { ...DEFAULT_AUTOMATION_CONFIG, ...config };
  if (!config.mode && config.autoPublish !== undefined) merged.mode = config.autoPublish ? 'fully_automatic' : 'approve_first';
  return { ownerKey, enabled: Boolean(row?.enabled), config: merged, lastRunAt: row?.last_run_at || null, lastError: row?.last_error || null };
}

export function setAutomationConfig(ownerKey, { enabled, ...config }) {
  const current = getAutomationConfig(ownerKey);
  const nextConfig = { ...current.config, ...config };
  getDb().prepare(`
    INSERT INTO automation_campaigns (owner_key, enabled, config, updated_at)
    VALUES (?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(owner_key) DO UPDATE SET enabled = excluded.enabled, config = excluded.config, updated_at = excluded.updated_at
  `).run(ownerKey, enabled === undefined ? (current.enabled ? 1 : 0) : (enabled ? 1 : 0), JSON.stringify(nextConfig));
  return getAutomationConfig(ownerKey);
}

export function setAutomationRunResult(ownerKey, { lastError = null } = {}) {
  getDb().prepare("UPDATE automation_campaigns SET last_run_at = datetime('now','localtime'), last_error = ?, updated_at = datetime('now','localtime') WHERE owner_key = ?").run(lastError, ownerKey);
}

export function getEnabledAutomationOwners() {
  return getDb().prepare('SELECT owner_key FROM automation_campaigns WHERE enabled = 1').all().map(row => row.owner_key);
}

export function getAutomationJob(ownerKey, rowIndex) {
  return getDb().prepare('SELECT * FROM automation_jobs WHERE owner_key = ? AND row_index = ?').get(ownerKey, rowIndex) || null;
}

export function claimAutomationJob({ ownerKey, rowIndex, contentHash }) {
  const db = getDb();
  db.prepare(`
    INSERT INTO automation_jobs (owner_key, row_index, content_hash)
    VALUES (?, ?, ?)
    ON CONFLICT(owner_key, row_index) DO UPDATE SET
      content_hash = CASE WHEN automation_jobs.status IN ('queued', 'failed') THEN excluded.content_hash ELSE automation_jobs.content_hash END,
      updated_at = datetime('now','localtime')
  `).run(ownerKey, rowIndex, contentHash);
  const result = db.prepare(`
    UPDATE automation_jobs
    SET status = 'processing', locked_at = datetime('now','localtime'), updated_at = datetime('now','localtime'), last_error = NULL
    WHERE owner_key = ? AND row_index = ?
      AND content_hash = ?
      AND retry_count < 3
      AND (
        status IN ('queued', 'failed', 'ready', 'review')
        OR (status IN ('generating', 'processing') AND (locked_at IS NULL OR datetime(locked_at) <= datetime('now','-10 minutes')))
      )
      AND (next_retry_at IS NULL OR datetime(next_retry_at) <= datetime('now'))
  `).run(ownerKey, rowIndex, contentHash);
  return result.changes === 1 ? getAutomationJob(ownerKey, rowIndex) : null;
}

export function updateAutomationJob(id, data = {}) {
  const allowed = ['status', 'content_hash', 'operation_name', 'video_ref', 'video_created_at', 'variant_group', 'variant_id', 'caption_variant', 'ai_score', 'engagement_score', 'engagement_updated_at', 'fb_post_id', 'run_id', 'post_link', 'retry_count', 'next_retry_at', 'last_error', 'locked_at'];
  const fields = [];
  const params = [];
  for (const key of allowed) {
    if (data[key] !== undefined) { fields.push(`${key} = ?`); params.push(data[key]); }
  }
  if (!fields.length) return getDb().prepare('SELECT * FROM automation_jobs WHERE id = ?').get(id);
  fields.push("updated_at = datetime('now','localtime')");
  params.push(id);
  getDb().prepare(`UPDATE automation_jobs SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  return getDb().prepare('SELECT * FROM automation_jobs WHERE id = ?').get(id);
}

export function markAutomationJobRetry(id, errorMessage, retryable = true) {
  const job = getDb().prepare('SELECT * FROM automation_jobs WHERE id = ?').get(id);
  if (!job) return null;
  const retryCount = retryable ? job.retry_count + 1 : 3;
  const exhausted = !retryable || retryCount >= 3;
  const nextRetryAt = exhausted ? null : new Date(Date.now() + Math.min(15, 2 ** retryCount) * 60_000).toISOString();
  return updateAutomationJob(id, { status: 'failed', retry_count: retryCount, next_retry_at: nextRetryAt, last_error: errorMessage || 'Automation failed', locked_at: null });
}

export function getAutomationJobs(ownerKey, limit = 20) {
  return getDb().prepare('SELECT * FROM automation_jobs WHERE owner_key = ? ORDER BY updated_at DESC, id DESC LIMIT ?').all(ownerKey, Math.min(100, Math.max(1, Number(limit) || 20)));
}

export function addAutomationEvent({ jobId, step, status = 'info', message = '', details = null }) {
  getDb().prepare('INSERT INTO automation_job_events (job_id, step, status, message, details) VALUES (?, ?, ?, ?, ?)').run(jobId, step, status, message, details ? JSON.stringify(details) : null);
}

export function getAutomationEvents(jobId) {
  return getDb().prepare('SELECT * FROM automation_job_events WHERE job_id = ? ORDER BY created_at ASC, id ASC').all(jobId).map(event => {
    let details = null;
    try { details = event.details ? JSON.parse(event.details) : null; } catch { details = null; }
    return { ...event, details };
  });
}

export function getAutomationUsage(ownerKey) {
  const db = getDb();
  const videosToday = db.prepare("SELECT COUNT(*) as count FROM automation_jobs WHERE owner_key = ? AND video_created_at IS NOT NULL AND date(video_created_at) = date('now','localtime')").get(ownerKey).count;
  const videosThisMonth = db.prepare("SELECT COUNT(*) as count FROM automation_jobs WHERE owner_key = ? AND video_created_at IS NOT NULL AND strftime('%Y-%m', video_created_at) = strftime('%Y-%m', 'now','localtime')").get(ownerKey).count;
  const publishedToday = db.prepare("SELECT COUNT(*) as count FROM automation_jobs WHERE owner_key = ? AND status = 'published' AND date(updated_at) = date('now','localtime')").get(ownerKey).count;
  const lastPublished = db.prepare("SELECT updated_at FROM automation_jobs WHERE owner_key = ? AND status = 'published' ORDER BY updated_at DESC LIMIT 1").get(ownerKey)?.updated_at || null;
  return { videosToday, videosThisMonth, publishedToday, lastPublished };
}

export function createAutomationRun({ id, ownerKey, totalJobs = 0 }) {
  getDb().prepare('INSERT INTO automation_runs (id, owner_key, total_jobs) VALUES (?, ?, ?)').run(id, ownerKey, totalJobs);
  return getDb().prepare('SELECT * FROM automation_runs WHERE id = ?').get(id);
}

export function updateAutomationRun(id, data = {}) {
  const allowed = ['status', 'total_jobs', 'completed_jobs', 'current_step', 'finished_at', 'error'];
  const fields = [];
  const params = [];
  for (const key of allowed) {
    if (data[key] !== undefined) { fields.push(`${key} = ?`); params.push(data[key]); }
  }
  if (!fields.length) return getDb().prepare('SELECT * FROM automation_runs WHERE id = ?').get(id);
  params.push(id);
  getDb().prepare(`UPDATE automation_runs SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  return getDb().prepare('SELECT * FROM automation_runs WHERE id = ?').get(id);
}

export function getAutomationRuns(ownerKey, limit = 20) {
  return getDb().prepare('SELECT * FROM automation_runs WHERE owner_key = ? ORDER BY started_at DESC LIMIT ?').all(ownerKey, Math.min(100, Math.max(1, Number(limit) || 20)));
}

export function getOptimalSlots(ownerKey, limit = 21) {
  return getDb().prepare('SELECT * FROM optimal_slots WHERE owner_key = ? ORDER BY weekday ASC, score DESC LIMIT ?').all(ownerKey, Math.min(100, Math.max(1, Number(limit) || 21)));
}

export function replaceOptimalSlots(ownerKey, slots = []) {
  const db = getDb();
  const write = db.prepare(`
    INSERT INTO optimal_slots (owner_key, weekday, hour, score, sample_size, source, analyzed_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(owner_key, weekday, hour) DO UPDATE SET score = excluded.score, sample_size = excluded.sample_size, source = excluded.source, analyzed_at = excluded.analyzed_at
  `);
  const transaction = db.transaction(items => items.forEach(slot => write.run(ownerKey, slot.weekday, slot.hour, slot.score, slot.sampleSize || 0, slot.source || 'facebook_insights')));
  transaction(Array.isArray(slots) ? slots.slice(0, 168) : []);
  return getOptimalSlots(ownerKey, 168);
}

export function getAIScore(ownerKey, contentHash) {
  const row = getDb().prepare('SELECT * FROM ai_content_scores WHERE owner_key = ? AND content_hash = ?').get(ownerKey, contentHash);
  if (!row) return null;
  try { return { ...row, score: JSON.parse(row.score_json) }; } catch { return null; }
}

export function saveAIScore({ ownerKey, contentHash, score, model = 'gpt-4o-mini' }) {
  getDb().prepare(`
    INSERT INTO ai_content_scores (owner_key, content_hash, score_json, model, updated_at)
    VALUES (?, ?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(owner_key, content_hash) DO UPDATE SET score_json = excluded.score_json, model = excluded.model, updated_at = excluded.updated_at
  `).run(ownerKey, contentHash, JSON.stringify(score), model);
  return getAIScore(ownerKey, contentHash);
}

export function getCampaignTemplates(ownerKey) {
  return getDb().prepare('SELECT * FROM campaign_templates WHERE owner_key = ? ORDER BY updated_at DESC, id DESC').all(ownerKey).map(item => {
    try { return { ...item, config: JSON.parse(item.config_json) }; } catch { return { ...item, config: {} }; }
  });
}

export function saveCampaignTemplate({ ownerKey, name, config }) {
  getDb().prepare(`
    INSERT INTO campaign_templates (owner_key, name, config_json, updated_at)
    VALUES (?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(owner_key, name) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at
  `).run(ownerKey, name, JSON.stringify(config || {}));
  return getCampaignTemplates(ownerKey).find(item => item.name === name) || null;
}

export function deleteCampaignTemplate(ownerKey, id) {
  return getDb().prepare('DELETE FROM campaign_templates WHERE owner_key = ? AND id = ?').run(ownerKey, id);
}

export function upsertNotificationChannel({ ownerKey, provider, secretEncrypted, metadata = {}, enabled = true }) {
  getDb().prepare(`
    INSERT INTO notification_channels (owner_key, provider, secret_encrypted, metadata, enabled, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(owner_key, provider) DO UPDATE SET secret_encrypted = excluded.secret_encrypted, metadata = excluded.metadata, enabled = excluded.enabled, updated_at = excluded.updated_at
  `).run(ownerKey, provider, secretEncrypted || null, JSON.stringify(metadata), enabled ? 1 : 0);
  return getDb().prepare('SELECT id, owner_key, provider, metadata, enabled, created_at, updated_at FROM notification_channels WHERE owner_key = ? AND provider = ?').get(ownerKey, provider);
}

export function getNotificationChannels(ownerKey) {
  return getDb().prepare('SELECT id, owner_key, provider, metadata, enabled, created_at, updated_at FROM notification_channels WHERE owner_key = ? ORDER BY provider').all(ownerKey).map(item => {
    try { return { ...item, metadata: JSON.parse(item.metadata || '{}') }; } catch { return item; }
  });
}

export function getNotificationChannel(ownerKey, provider) {
  return getDb().prepare('SELECT * FROM notification_channels WHERE owner_key = ? AND provider = ? AND enabled = 1').get(ownerKey, provider) || null;
}

export function deleteNotificationChannel(ownerKey, provider) {
  return getDb().prepare('DELETE FROM notification_channels WHERE owner_key = ? AND provider = ?').run(ownerKey, provider);
}

export function addNotificationLog({ ownerKey, provider, event, status = 'pending', payload = null, response = null, error = null }) {
  const result = getDb().prepare('INSERT INTO notification_log (owner_key, provider, event, status, payload, response, error) VALUES (?, ?, ?, ?, ?, ?, ?)').run(ownerKey, provider, event, status, payload ? JSON.stringify(payload) : null, response ? JSON.stringify(response) : null, error);
  return result.lastInsertRowid;
}

export function getNotificationLogs(ownerKey, limit = 50) {
  return getDb().prepare('SELECT * FROM notification_log WHERE owner_key = ? ORDER BY created_at DESC, id DESC LIMIT ?').all(ownerKey, Math.min(100, Math.max(1, Number(limit) || 50)));
}

export function getVideoProjects(ownerKey, limit = 50) {
  return getDb().prepare('SELECT * FROM video_projects WHERE owner_key = ? ORDER BY updated_at DESC, id DESC LIMIT ?').all(ownerKey, Math.min(100, Math.max(1, Number(limit) || 50))).map(parseVideoProject);
}

export function getVideoProject(id, ownerKey) {
  const project = getDb().prepare('SELECT * FROM video_projects WHERE id = ? AND owner_key = ?').get(Number(id), ownerKey);
  return project ? parseVideoProject(project) : null;
}

export function createVideoProject({ ownerKey, name, sourceFileId = null, sourceFileName = null, sourceMimeType = null, settings = {}, brief = {}, status = 'draft' }) {
  const result = getDb().prepare(`
    INSERT INTO video_projects (owner_key, name, source_file_id, source_file_name, source_mime_type, settings_json, brief_json, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(ownerKey, name, sourceFileId, sourceFileName, sourceMimeType, JSON.stringify(settings || {}), JSON.stringify(brief || {}), status);
  return getVideoProject(result.lastInsertRowid, ownerKey);
}

export function updateVideoProject(id, ownerKey, data = {}) {
  const current = getVideoProject(id, ownerKey);
  if (!current) return null;
  const fields = [];
  const params = [];
  if (data.name !== undefined) { fields.push('name = ?'); params.push(data.name); }
  if (data.sourceFileId !== undefined) { fields.push('source_file_id = ?'); params.push(data.sourceFileId); }
  if (data.sourceFileName !== undefined) { fields.push('source_file_name = ?'); params.push(data.sourceFileName); }
  if (data.sourceMimeType !== undefined) { fields.push('source_mime_type = ?'); params.push(data.sourceMimeType); }
  if (data.settings !== undefined) { fields.push('settings_json = ?'); params.push(JSON.stringify(data.settings || {})); }
  if (data.brief !== undefined) { fields.push('brief_json = ?'); params.push(JSON.stringify(data.brief || {})); }
  if (data.status !== undefined) { fields.push('status = ?'); params.push(data.status); }
  if (!fields.length) return current;
  fields.push("updated_at = datetime('now','localtime')");
  params.push(Number(id), ownerKey);
  getDb().prepare(`UPDATE video_projects SET ${fields.join(', ')} WHERE id = ? AND owner_key = ?`).run(...params);
  return getVideoProject(id, ownerKey);
}

export function deleteVideoProject(id, ownerKey) {
  return getDb().prepare('DELETE FROM video_projects WHERE id = ? AND owner_key = ?').run(Number(id), ownerKey);
}

export function getAccountByEmail(email) {
  return getDb().prepare('SELECT id, email, password_hash, display_name, role, status, created_at, updated_at FROM accounts WHERE email = ?').get(String(email || '').trim().toLowerCase()) || null;
}

export function createAccount({ email, passwordHash, displayName = '', role = 'owner' }) {
  getDb().prepare(`
    INSERT INTO accounts (email, password_hash, display_name, role, status)
    VALUES (?, ?, ?, ?, 'active')
  `).run(String(email).trim().toLowerCase(), passwordHash, String(displayName || '').trim(), role);
  return getAccountByEmail(email);
}

const accountSummaryColumns = 'id, email, display_name, role, status, created_at, updated_at';

// These helpers intentionally never select password_hash. They are used only by
// the platform-admin console and keep credential material out of API responses.
export function getAccounts(limit = 100) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
  return getDb().prepare(`SELECT ${accountSummaryColumns} FROM accounts ORDER BY datetime(created_at) DESC, id DESC LIMIT ?`).all(safeLimit);
}

export function getAccountSummaryById(id) {
  return getDb().prepare(`SELECT ${accountSummaryColumns} FROM accounts WHERE id = ?`).get(Number(id)) || null;
}

export function updateAccountStatus(id, status) {
  getDb().prepare("UPDATE accounts SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(status, Number(id));
  return getAccountSummaryById(id);
}

export function resetAccountPassword(id, passwordHash) {
  getDb().prepare("UPDATE accounts SET password_hash = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(passwordHash, Number(id));
  return getAccountSummaryById(id);
}

export function getAdminAccountCount() {
  return getDb().prepare("SELECT COUNT(*) AS count FROM accounts WHERE role = 'admin'").get().count;
}

export function updateAccountRole(id, role) {
  getDb().prepare("UPDATE accounts SET role = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(role, Number(id));
  return getAccountSummaryById(id);
}

export function updateAccountProfile(id, displayName) {
  getDb().prepare("UPDATE accounts SET display_name = ?, updated_at = datetime('now','localtime') WHERE id = ?").run(String(displayName || '').trim(), Number(id));
  return getAccountSummaryById(id);
}

function parseVideoProject(project) {
  const parse = value => { try { return JSON.parse(value || '{}'); } catch { return {}; } };
  return { ...project, settings: parse(project.settings_json), brief: parse(project.brief_json) };
}
