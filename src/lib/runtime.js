function isPostgresRuntimeConfigured() {
  const provider = String(process.env.DATABASE_PROVIDER || '').trim().toLowerCase();
  return provider === 'postgres' || (!provider && Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL));
}

export function isVercelProduction() {
  return process.env.VERCEL_ENV === 'production';
}

export function isEphemeralDatabaseBlocked() {
  // Vercel functions do not provide durable local storage. A production
  // override here would silently lose accounts, drafts and scheduled posts.
  return isVercelProduction() && !isPostgresRuntimeConfigured();
}

export function getDatabaseReadiness() {
  if (isEphemeralDatabaseBlocked()) {
    return { ready: false, provider: 'sqlite', reason: 'Vercel Production không được dùng SQLite ephemeral.' };
  }
  return { ready: true, provider: isPostgresRuntimeConfigured() ? 'postgres' : 'sqlite', reason: null };
}

export function assertDatabaseReady() {
  if (isEphemeralDatabaseBlocked()) {
    throw new Error('Database Production chưa sẵn sàng: hãy migrate SQLite sang database managed trước khi bật Vercel Production.');
  }
}
