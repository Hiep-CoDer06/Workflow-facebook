import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import pg from 'pg';

const { Client } = pg;
const root = process.cwd();
const sqlitePath = process.env.SQLITE_PATH || path.join(root, 'data.db');
const schemaPath = path.join(root, 'scripts', 'postgres-schema.sql');
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

const tables = [
  'settings',
  'posts',
  'connections',
  'oauth_states',
  'automation_campaigns',
  'automation_jobs',
  'automation_job_events',
  'automation_runs',
  'optimal_slots',
  'ai_content_scores',
  'notification_channels',
  'notification_log',
  'campaign_templates',
  'post_versions',
  'publish_attempts',
  'templates',
  'inbox_threads',
  'audit_logs',
  'feedback',
  'video_projects',
];

function quoteIdentifier(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function sslForConnection(value) {
  if (process.env.PGSSLMODE === 'disable') return false;
  if (process.env.PGSSLMODE === 'require' || /sslmode=require/i.test(value)) return { rejectUnauthorized: false };
  return undefined;
}

function hasColumn(columns, name) {
  return columns.includes(name);
}

const migratedColumns = {
  posts: ['drive_file_id', 'approval_status', 'scheduled_timezone', 'retry_count', 'next_retry_at', 'last_error', 'idempotency_key', 'owner_key'],
  automation_jobs: ['video_created_at', 'variant_group', 'variant_id', 'caption_variant', 'ai_score', 'engagement_score', 'engagement_updated_at', 'fb_post_id', 'run_id'],
  audit_logs: ['owner_key'],
  templates: ['category', 'tags'],
};

function normalizedRows(sqlite, table, sourceColumns) {
  const rows = sqlite.prepare(`SELECT * FROM ${quoteIdentifier(table)}`).all();
  return rows.map((row) => {
    const next = { ...row };
    if (table === 'posts' && !hasColumn(sourceColumns, 'owner_key')) next.owner_key = process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
    if (table === 'audit_logs' && !hasColumn(sourceColumns, 'owner_key')) next.owner_key = next.actor_email || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
    if (table === 'posts' && !next.idempotency_key && next.id != null) next.idempotency_key = `post-${next.id}`;
    return next;
  });
}

async function tableCount(client, table) {
  const result = await client.query(`SELECT COUNT(*)::int AS count FROM ${quoteIdentifier(table)}`);
  return result.rows[0].count;
}

async function copyTable({ client, sqlite, table }) {
  const sourceColumns = sqlite.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all().map((column) => column.name);
  const targetColumns = [...new Set([...sourceColumns, ...(migratedColumns[table] || [])])];
  const rows = normalizedRows(sqlite, table, sourceColumns);
  let copied = 0;

  for (const row of rows) {
    const columns = targetColumns.filter((column) => Object.prototype.hasOwnProperty.call(row, column));
    if (!columns.length) continue;
    const values = columns.map((column) => row[column]);
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
    const query = `INSERT INTO ${quoteIdentifier(table)} (${columns.map(quoteIdentifier).join(', ')}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
    await client.query(query, values);
    copied += 1;
  }
  return { source: rows.length, copied };
}

async function resetSequences(client) {
  for (const table of tables) {
    if (table === 'settings' || table === 'oauth_states' || table === 'automation_campaigns' || table === 'automation_runs' || table === 'ai_content_scores') continue;
    await client.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM ${quoteIdentifier(table)}), 1), 1), (SELECT COUNT(*) > 0 FROM ${quoteIdentifier(table)}))`);
  }
}

async function main() {
  if (!connectionString) throw new Error('Thiếu DATABASE_URL hoặc POSTGRES_URL. Hãy đặt biến môi trường rồi chạy lại.');
  if (!fs.existsSync(sqlitePath)) throw new Error(`Không tìm thấy SQLite database: ${sqlitePath}`);
  if (!fs.existsSync(schemaPath)) throw new Error(`Không tìm thấy schema: ${schemaPath}`);

  const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  const client = new Client({ connectionString, ssl: sslForConnection(connectionString) });
  const replaceTarget = process.argv.includes('--replace');

  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query(fs.readFileSync(schemaPath, 'utf8'));

    if (replaceTarget) {
      if (process.env.ALLOW_TARGET_REPLACE !== 'true') {
        throw new Error('Để xoá dữ liệu đích, hãy chạy lại với ALLOW_TARGET_REPLACE=true và --replace.');
      }
      const reverseTables = [...tables].reverse();
      await client.query(`TRUNCATE ${reverseTables.map(quoteIdentifier).join(', ')} RESTART IDENTITY CASCADE`);
    }

    const report = [];
    for (const table of tables) {
      const result = await copyTable({ client, sqlite, table });
      const target = await tableCount(client, table);
      report.push({ table, source: result.source, inserted: result.copied, target });
    }
    await resetSequences(client);
    await client.query('COMMIT');

    console.table(report);
    const mismatches = report.filter((item) => item.target < item.source);
    if (mismatches.length) {
      throw new Error(`Migration chưa đủ dữ liệu ở: ${mismatches.map((item) => item.table).join(', ')}`);
    }
    console.log(`Migration complete: ${report.length} tables verified.`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    sqlite.close();
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
});
