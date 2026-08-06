import { getAllPosts, getAutomationEvents, getAutomationJobs, getAutomationRuns } from '@/lib/db-runtime';
import { getFacebookCredentials } from '@/lib/facebook';

const analyticsCache = new Map();

function postIdFromLink(link) {
  const match = String(link || '').match(/(?:posts|videos|photos|story_fbid=)[^/=?]*[/?=]([^/?&]+)/i);
  return match?.[1] || String(link || '').split('/').pop() || '';
}

async function fetchFacebookEngagement(ownerKey, days = 90) {
  const credentials = await getFacebookCredentials(ownerKey);
  if (!credentials) return { available: false, posts: [] };
  const until = Math.floor(Date.now() / 1000);
  const since = until - Math.min(180, Math.max(7, Number(days) || 90)) * 86400;
  const url = new URL(`https://graph.facebook.com/v19.0/${credentials.pageId}/posts`);
  url.searchParams.set('fields', 'id,message,created_time,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)');
  url.searchParams.set('since', String(since));
  url.searchParams.set('until', String(until));
  url.searchParams.set('limit', '100');
  url.searchParams.set('access_token', credentials.token);
  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error?.message || 'Không thể tải Facebook Insights.');
  return { available: true, posts: (data.data || []).map(post => ({
    id: post.id,
    message: post.message || '',
    createdTime: post.created_time,
    reactions: Number(post.reactions?.summary?.total_count || 0),
    comments: Number(post.comments?.summary?.total_count || 0),
    shares: Number(post.shares?.count || 0),
  })).map(post => ({ ...post, engagement: post.reactions + post.comments * 2 + post.shares * 3 })) };
}

export async function getCampaignAnalytics(ownerKey, { days = 90 } = {}) {
  const cacheKey = `${ownerKey}:${days}`;
  const cached = analyticsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const jobs = await getAutomationJobs(ownerKey, 500);
  const eventGroups = await Promise.all(jobs.map(async job => (await getAutomationEvents(job.id)).map(event => ({ ...event, jobId: job.id }))));
  const events = eventGroups.flat();
  const runs = await getAutomationRuns(ownerKey, 30);
  const automationPublished = jobs.filter(job => job.status === 'published');
  const durations = automationPublished.map(job => Date.parse(String(job.updated_at).replace(' ', 'T')) - Date.parse(String(job.created_at).replace(' ', 'T'))).filter(value => Number.isFinite(value) && value >= 0);
  let remote = { available: false, posts: [] };
  let facebookError = null;
  try { remote = await fetchFacebookEngagement(ownerKey, days); } catch (error) { facebookError = error.message; }
  const engagementById = new Map(remote.posts.map(post => [post.id, post]));
  const topPerforming = automationPublished.map(job => {
    const post = engagementById.get(job.fb_post_id || postIdFromLink(job.post_link));
    return { ...job, engagement: post?.engagement || 0, reactions: post?.reactions || 0, comments: post?.comments || 0, shares: post?.shares || 0 };
  }).sort((a, b) => b.engagement - a.engagement).slice(0, 10);
  const variantMap = new Map();
  for (const job of jobs.filter(item => item.variant_id)) {
    const key = job.variant_id;
    const item = variantMap.get(key) || { variantId: key, published: 0, totalEngagement: 0, sampleSize: 0 };
    const post = engagementById.get(job.fb_post_id || postIdFromLink(job.post_link));
    item.published += job.status === 'published' ? 1 : 0;
    item.totalEngagement += post?.engagement || 0;
    item.sampleSize += post ? 1 : 0;
    variantMap.set(key, item);
  }
  const manualPosts = (await getAllPosts({ ownerKey, platform: 'facebook' })).filter(post => post.status === 'published' && !automationPublished.some(job => job.post_link && post.fb_post_id && job.post_link.includes(post.fb_post_id)));
  const manualEngagement = manualPosts.map(post => engagementById.get(post.fb_post_id)?.engagement || 0).filter(Boolean);
  const autoEngagement = topPerforming.map(post => post.engagement).filter(Boolean);
  const result = {
    periodDays: days,
    successRate: jobs.length ? Number((automationPublished.length / jobs.length * 100).toFixed(1)) : 0,
    totalJobs: jobs.length,
    published: automationPublished.length,
    failed: jobs.filter(job => job.status === 'failed').length,
    averageTimeToPublishMinutes: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length / 60) : 0,
    events: events.length,
    runs,
    topPerforming,
    variants: [...variantMap.values()].map(item => ({ ...item, averageEngagement: item.sampleSize ? Number((item.totalEngagement / item.sampleSize).toFixed(1)) : 0 })).sort((a, b) => b.averageEngagement - a.averageEngagement),
    comparison: { automatedAverage: autoEngagement.length ? Number((autoEngagement.reduce((a, b) => a + b, 0) / autoEngagement.length).toFixed(1)) : 0, manualAverage: manualEngagement.length ? Number((manualEngagement.reduce((a, b) => a + b, 0) / manualEngagement.length).toFixed(1)) : 0, automatedSample: autoEngagement.length, manualSample: manualEngagement.length },
    facebookAvailable: remote.available,
    facebookError,
    syncedAt: new Date().toISOString(),
  };
  analyticsCache.set(cacheKey, { at: Date.now(), value: result });
  return result;
}
