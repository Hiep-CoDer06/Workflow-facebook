import pg from 'pg';

const { Pool } = pg;
pg.types.setTypeParser(20, value => Number(value));
let pool;

function sslForConnection(connectionString) {
  if (process.env.PGSSLMODE === 'disable') return false;
  if (process.env.PGSSLMODE === 'require' || /sslmode=require/i.test(connectionString)) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

function normalizeConnectionString(connectionString) {
  // Avoid pg's legacy sslmode=require warning while preserving explicit TLS.
  return connectionString
    .replace(/([?&])sslmode=require(&|$)/gi, (_, prefix, suffix) => suffix === '&' ? prefix : '')
    .replace(/[?&]$/, '');
}

export function isPostgresConfigured() {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

export function getPostgresPool() {
  const rawConnectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const connectionString = rawConnectionString && normalizeConnectionString(rawConnectionString);
  if (!connectionString) throw new Error('Thiếu DATABASE_URL hoặc POSTGRES_URL.');
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: Math.min(10, Math.max(1, Number(process.env.PG_POOL_MAX) || 5)),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ssl: sslForConnection(rawConnectionString),
    });
    pool.on('error', (error) => console.error('PostgreSQL pool error:', error));
  }
  return pool;
}

export async function queryPostgres(text, values = []) {
  return getPostgresPool().query(text, values);
}

export async function closePostgresPool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
