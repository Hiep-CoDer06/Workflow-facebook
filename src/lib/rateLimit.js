const buckets = new Map();

export function checkRateLimit(key, { limit = 30, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    buckets.set(key, { startedAt: now, count: 1 });
    return { allowed: true, remaining: limit - 1 };
  }
  current.count += 1;
  return { allowed: current.count <= limit, remaining: Math.max(0, limit - current.count), retryAfter: Math.ceil((windowMs - (now - current.startedAt)) / 1000) };
}

const KNOWN_USER_ERRORS = new Set([
  'FACEBOOK_NOT_CONFIGURED',
  'CONTENT_REQUIRED',
  'VEO_NOT_CONFIGURED',
  'GOOGLE_NOT_CONFIGURED',
]);

export function safeErrorMessage(error, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.') {
  if (!error) return fallback;
  if (KNOWN_USER_ERRORS.has(error.code)) return error.message;
  if (error.status && error.status < 500) return error.message || fallback;
  if (process.env.NODE_ENV !== 'production') return error.message || fallback;
  return fallback;
}
