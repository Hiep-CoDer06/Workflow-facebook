import assert from 'node:assert/strict';
import fs from 'node:fs';

const requiredFiles = [
  'src/app/api/facebook/oauth/start/route.js',
  'src/app/api/scheduler/route.js',
  'src/app/api/cron/publish/route.js',
  'src/app/api/cron/automation/route.js',
  'src/app/api/auth/session/route.js',
  'src/lib/scheduler.js',
  'src/lib/session.js',
  'src/lib/runtime.js',
  'src/app/api/diagnostics/route.js',
  'src/app/api/team/route.js',
  'src/app/api/import/route.js',
  'src/app/api/export/route.js',
  'src/app/api/automation/analytics/route.js',
  'src/app/api/automation/optimal-slots/route.js',
  'src/app/api/automation/notifications/route.js',
  'src/app/api/automation/templates/route.js',
  'src/app/api/video/projects/route.js',
  'src/app/api/content-pipelines/route.js',
  'src/app/api/content-pipelines/[id]/route.js',
  'src/app/api/content-pipelines/[id]/generate/route.js',
  'src/app/api/content-pipelines/[id]/media/route.js',
  'src/app/api/content-pipelines/[id]/media/reorder/route.js',
  'src/app/api/content-pipelines/[id]/schedule/route.js',
  'src/app/api/content-pipelines/[id]/publish/route.js',
  'src/lib/content-pipelines.js',
  'src/components/facebook-pipeline/FacebookPipelineList.jsx',
  'src/components/facebook-pipeline/FacebookPipelineWorkspace.jsx',
  'src/app/api/auth/register/route.js',
  'src/lib/passwords.js',
  'src/app/api/auth/logout/route.js',
  'src/app/api/auth/logout-all/route.js',
  'src/app/api/profile/route.js',
  'src/app/api/profile/password/route.js',
  'src/lib/admin-access.js',
  'src/app/api/admin/accounts/route.js',
  'src/components/AccountAdminPanel.jsx',
  'src/app/profile/page.js',
  'src/app/api/ai/video-brief/route.js',
  'src/app/api/ai/video-edit-plan/route.js',
  'src/app/api/ai/content-to-video/route.js',
  'src/app/video-studio/page.js',
  'src/app/video-workflows/page.js',
  'src/app/video-templates/page.js',
  'src/app/video-publish/page.js',
  'src/app/admin/page.js',
  'src/app/api/admin/overview/route.js',
  'src/app/api/posts/bulk/route.js',
  'src/app/audit/page.js',
  'src/app/login/page.js',
  'public/sw.js',
  'vercel.json',
  '.gitignore',
  'scripts/postgres-schema.sql',
  'scripts/migrate-sqlite-to-postgres.mjs',
  'src/lib/postgres.js',
  'src/lib/db-runtime.js',
];
for (const file of requiredFiles) assert.equal(fs.existsSync(file), true, `Missing ${file}`);
const composer = fs.readFileSync('src/components/PipelineComposer.jsx', 'utf8');
assert.equal((composer.match(/const minimumSchedule/g) || []).length, 1, 'minimumSchedule must have one declaration');
const oauth = fs.readFileSync('src/app/api/facebook/oauth/start/route.js', 'utf8');
assert.equal(oauth.includes('read_insights'), false, 'read_insights must not be in initial OAuth scope');
const automation = fs.readFileSync('src/lib/automation.js', 'utf8');
assert.equal(automation.includes('scoreContentWithAI'), true, 'AI quality gate must be wired');
assert.equal(automation.includes('notifyCampaign'), true, 'automation notifications must be wired');
const database = fs.readFileSync('src/lib/db.js', 'utf8');
for (const table of ['optimal_slots', 'notification_channels', 'campaign_templates', 'automation_runs', 'video_projects']) assert.equal(database.includes(`CREATE TABLE IF NOT EXISTS ${table}`), true, `Missing ${table} schema`);
const scheduler = fs.readFileSync('src/lib/scheduler.js', 'utf8');
assert.equal(scheduler.includes('CRON_SECRET'), true, 'CRON_SECRET must protect Vercel cron');
assert.equal(scheduler.includes('claimDuePost'), true, 'Scheduler must keep atomic post claiming');
assert.equal(scheduler.includes("if (process.env.NODE_ENV === 'production') return false"), true, 'Scheduler must fail closed in production without a secret');
const identity = fs.readFileSync('src/lib/identity.js', 'utf8');
assert.equal(identity.includes('readWorkspaceSession'), true, 'Workspace identity must support signed sessions');
assert.equal(identity.includes('credentialChangedAt'), true, 'Password changes must invalidate existing signed sessions');
assert.equal(fs.readFileSync('src/app/api/auth/register/route.js', 'utf8').includes("role: 'user'"), true, 'Public registration must create only user accounts');
const importRoute = fs.readFileSync('src/app/api/import/route.js', 'utf8');
assert.equal(importRoute.includes('owner_key: access.email ||'), true, 'Imported posts must be workspace-scoped');
const runtime = fs.readFileSync('src/lib/runtime.js', 'utf8');
assert.equal(runtime.includes('isEphemeralDatabaseBlocked'), true, 'Production must block ephemeral SQLite');
assert.equal(runtime.includes("ALLOW_EPHEMERAL_SQLITE !== 'true'"), false, 'Production must never permit ephemeral SQLite via an environment override');
const predeployCheck = fs.readFileSync('scripts/predeploy-check.mjs', 'utf8');
assert.equal(predeployCheck.includes('CONNECTION_ENCRYPTION_KEY'), true, 'Deployment preflight must verify connection encryption');
assert.equal(predeployCheck.includes('NEXT_PUBLIC_BASE_URL'), true, 'Deployment preflight must verify the public base URL');
assert.equal(database.includes('getDuePosts(ownerKey = null)'), true, 'Due-post queries must support workspace scoping');
assert.equal(database.includes('getScopedSettingKey'), true, 'JSON settings must support workspace scoping');
assert.equal(fs.readFileSync('src/app/api/brand/route.js', 'utf8').includes("setJsonSetting('brand_profile', profile, access.email || 'local-owner')"), true, 'Brand settings must be workspace-scoped');
const diagnostics = fs.readFileSync('src/app/api/diagnostics/route.js', 'utf8');
assert.equal(diagnostics.includes('const ownerKey =') && diagnostics.includes('getDuePosts(ownerKey)'), true, 'Diagnostics due count must be workspace-scoped');
const vercel = fs.readFileSync('vercel.json', 'utf8');
const vercelConfig = JSON.parse(vercel);
assert.equal(vercelConfig.crons?.length, 1, 'Hobby deployment must register only one native cron');
assert.equal(vercelConfig.crons?.[0]?.path, '/api/cron/publish', 'Hobby native cron path is incorrect');
assert.equal(vercelConfig.crons?.[0]?.schedule, '0 0 * * *', 'Hobby native cron must run once per day');
const vercelIgnore = fs.readFileSync('.vercelignore', 'utf8');
for (const ignoredPath of ['.next', '.next-stale-cache', 'node_modules', '.env.local', 'data.db']) {
  assert.equal(vercelIgnore.includes(ignoredPath), true, `Vercel upload must exclude ${ignoredPath}`);
}
const migration = fs.readFileSync('scripts/migrate-sqlite-to-postgres.mjs', 'utf8');
assert.equal(migration.includes('BEGIN'), true, 'Database migration must use a transaction');
assert.equal(migration.includes('ON CONFLICT DO NOTHING'), true, 'Database migration must be rerunnable');
assert.equal(migration.includes('ALLOW_TARGET_REPLACE'), true, 'Target replacement must require an explicit guard');
const schema = fs.readFileSync('scripts/postgres-schema.sql', 'utf8');
assert.equal(schema.includes('CREATE TABLE IF NOT EXISTS posts'), true, 'Postgres posts schema is missing');
assert.equal(schema.includes('owner_key TEXT NOT NULL'), true, 'Postgres workspace ownership column is missing');
const runtimeDb = fs.readFileSync('src/lib/db-runtime.js', 'utf8');
assert.equal(runtimeDb.includes("DATABASE_PROVIDER") && runtimeDb.includes("db-postgres"), true, 'Runtime database adapter must support PostgreSQL');
assert.equal(runtimeDb.includes('getVideoProjects') && runtimeDb.includes('updateVideoProject'), true, 'Video project persistence must be exposed through the runtime adapter');
assert.equal(runtimeDb.includes('getAccounts') && runtimeDb.includes('resetAccountPassword'), true, 'Account administration must be exposed through the runtime adapter');
const accountAdminRoute = fs.readFileSync('src/app/api/admin/accounts/route.js', 'utf8');
assert.equal(accountAdminRoute.includes('checkPlatformAdmin'), true, 'Account administration must require the platform admin');
assert.equal(accountAdminRoute.includes('password_hash'), true, 'Account route must document that password hashes are not returned');
const accountAdminPanel = fs.readFileSync('src/components/AccountAdminPanel.jsx', 'utf8');
assert.equal(accountAdminPanel.includes('if (accounts === undefined) return null;'), true, 'Account admin panel must not render before account data is loaded');
const rootLayout = fs.readFileSync('src/app/layout.js', 'utf8');
assert.equal(rootLayout.includes('suppressHydrationWarning'), true, 'Root layout must tolerate browser-extension attributes without a hydration error');
const appShell = fs.readFileSync('src/components/AppShell.jsx', 'utf8');
assert.equal(appShell.includes("'min-h-screen w-full flex-1'"), true, 'Public pages must fill the flex viewport instead of exposing the body background');
assert.equal(fs.readFileSync('src/lib/ai.js', 'utf8').includes('generateAIVideoBrief'), true, 'AI Video Brief must be available');
assert.equal(fs.readFileSync('src/lib/ai.js', 'utf8').includes('generateAIAutoEditPlan'), true, 'AI Auto Edit Plan must be available');
const contentPipelines = fs.readFileSync('src/lib/content-pipelines.js', 'utf8');
assert.equal(contentPipelines.includes("STORE_KEY = 'facebook_content_pipelines'"), true, 'Facebook Pipeline must persist drafts in the workspace database');
assert.equal(contentPipelines.includes('expectedVersion'), true, 'Facebook Pipeline autosave must protect against version conflicts');
const pipelinePublish = fs.readFileSync('src/app/api/content-pipelines/[id]/publish/route.js', 'utf8');
assert.equal(pipelinePublish.includes('body.confirm !== true'), true, 'Facebook Pipeline publish must require explicit confirmation');
assert.equal(pipelinePublish.includes('getFacebookCredentials'), true, 'Facebook Pipeline publish must validate the server-side Facebook connection');
const pipelineMedia = fs.readFileSync('src/app/api/content-pipelines/[id]/media/route.js', 'utf8');
assert.equal(pipelineMedia.includes('listDriveFiles'), true, 'Facebook Pipeline media must validate files against the workspace Drive library');
console.log('Verification passed: all deployment and product invariants checked.');
