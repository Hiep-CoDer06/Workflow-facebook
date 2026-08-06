-- WangHie PostgreSQL schema.
-- Dates remain TEXT for this first migration so existing SQLite values are preserved exactly.
-- Runtime code must use parameterized queries and keep owner_key on every workspace-owned record.

CREATE TABLE IF NOT EXISTS posts (
  id BIGSERIAL PRIMARY KEY,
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
  owner_key TEXT NOT NULL DEFAULT 'local-owner',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS connections (
  id BIGSERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  secret_encrypted TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'connected',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_key, provider)
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS automation_campaigns (
  owner_key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  config TEXT NOT NULL DEFAULT '{}',
  last_run_at TEXT,
  last_error TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS automation_jobs (
  id BIGSERIAL PRIMARY KEY,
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
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_key, row_index)
);

CREATE TABLE IF NOT EXISTS automation_job_events (
  id BIGSERIAL PRIMARY KEY,
  job_id BIGINT NOT NULL REFERENCES automation_jobs(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'info',
  message TEXT,
  details TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS automation_runs (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  total_jobs INTEGER NOT NULL DEFAULT 0,
  completed_jobs INTEGER NOT NULL DEFAULT 0,
  current_step TEXT,
  started_at TEXT DEFAULT CURRENT_TIMESTAMP,
  finished_at TEXT,
  error TEXT
);

CREATE TABLE IF NOT EXISTS optimal_slots (
  id BIGSERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  weekday INTEGER NOT NULL,
  hour INTEGER NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  sample_size INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'facebook_insights',
  analyzed_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_key, weekday, hour)
);

CREATE TABLE IF NOT EXISTS ai_content_scores (
  owner_key TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  score_json TEXT NOT NULL,
  model TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(owner_key, content_hash)
);

CREATE TABLE IF NOT EXISTS notification_channels (
  id BIGSERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  secret_encrypted TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_key, provider)
);

CREATE TABLE IF NOT EXISTS notification_log (
  id BIGSERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  event TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  payload TEXT,
  response TEXT,
  error TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS campaign_templates (
  id BIGSERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_key, name)
);

CREATE TABLE IF NOT EXISTS post_versions (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  reason TEXT DEFAULT 'manual',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS publish_attempts (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT REFERENCES posts(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'started',
  fb_post_id TEXT,
  error TEXT,
  started_at TEXT DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS templates (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  tone TEXT DEFAULT '',
  content TEXT NOT NULL,
  category TEXT DEFAULT 'general',
  tags TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inbox_threads (
  id BIGSERIAL PRIMARY KEY,
  external_id TEXT,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'open',
  priority TEXT DEFAULT 'normal',
  sentiment TEXT DEFAULT 'neutral',
  reply TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  actor_email TEXT,
  owner_key TEXT NOT NULL DEFAULT 'local-owner',
  details TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feedback (
  id BIGSERIAL PRIMARY KEY,
  email TEXT,
  rating INTEGER,
  message TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS video_projects (
  id BIGSERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  name TEXT NOT NULL,
  source_file_id TEXT,
  source_file_name TEXT,
  source_mime_type TEXT,
  settings_json TEXT NOT NULL DEFAULT '{}',
  brief_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_posts_idempotency_key ON posts(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_posts_scheduler_due ON posts(status, approval_status, scheduled_at, next_retry_at, owner_key);
CREATE INDEX IF NOT EXISTS idx_posts_owner_updated ON posts(owner_key, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_owner_created ON audit_logs(owner_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_automation_jobs_owner_status ON automation_jobs(owner_key, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_automation_events_job_created ON automation_job_events(job_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_optimal_slots_owner_day ON optimal_slots(owner_key, weekday, score DESC);
CREATE INDEX IF NOT EXISTS idx_video_projects_owner_updated ON video_projects(owner_key, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
