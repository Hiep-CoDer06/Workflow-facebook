import { getFacebookCredentials } from '@/lib/facebook';
import { getOptimalSlots, replaceOptimalSlots } from '@/lib/db-runtime';

const GRAPH_VERSION = 'v19.0';

function scorePost(post) {
  return Number(post.reactions?.summary?.total_count || 0)
    + Number(post.comments?.summary?.total_count || 0) * 2
    + Number(post.shares?.count || 0) * 3;
}

export async function analyzeOptimalSlots(ownerKey, { days = 90 } = {}) {
  const credentials = await getFacebookCredentials(ownerKey);
  if (!credentials) return { configured: false, slots: [] };
  const until = Math.floor(Date.now() / 1000);
  const since = until - Math.min(180, Math.max(14, Number(days) || 90)) * 86400;
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${credentials.pageId}/posts`);
  url.searchParams.set('fields', 'id,created_time,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)');
  url.searchParams.set('since', String(since));
  url.searchParams.set('until', String(until));
  url.searchParams.set('limit', '100');
  url.searchParams.set('access_token', credentials.token);
  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error?.message || 'Không thể phân tích giờ đăng Facebook.');

  const buckets = new Map();
  for (const post of data.data || []) {
    const date = new Date(post.created_time);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getDay()}-${date.getHours()}`;
    const current = buckets.get(key) || { weekday: date.getDay(), hour: date.getHours(), score: 0, sampleSize: 0 };
    current.score += scorePost(post);
    current.sampleSize += 1;
    buckets.set(key, current);
  }
  const slots = [...buckets.values()].map(slot => ({ ...slot, score: Number((slot.score / Math.max(1, slot.sampleSize)).toFixed(2)) })).sort((a, b) => b.score - a.score);
  await replaceOptimalSlots(ownerKey, slots);
  return { configured: true, slots: await getOptimalSlots(ownerKey, 168), analyzedPosts: data.data?.length || 0, analyzedAt: new Date().toISOString() };
}

export async function getBestSmartSlot(ownerKey, weekday, { start = '00:00', end = '23:59' } = {}) {
  const startHour = Number(String(start).slice(0, 2)) || 0;
  const endHour = Number(String(end).slice(0, 2)) || 23;
  return (await getOptimalSlots(ownerKey, 168)).filter(slot => slot.weekday === weekday && slot.hour >= startHour && slot.hour <= endHour).sort((a, b) => b.score - a.score)[0] || null;
}
