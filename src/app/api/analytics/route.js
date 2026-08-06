import { NextResponse } from 'next/server';
import { getFacebookCredentials } from '@/lib/facebook';
import { getWorkspaceIdentity } from '@/lib/identity';

const GRAPH_VERSION = 'v19.0';

function sumInsight(values = []) {
  return values.reduce((total, point) => total + Number(point.value || 0), 0);
}

export async function GET(request) {
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const credentials = await getFacebookCredentials(access.ownerKey);
  if (!credentials) return NextResponse.json({ configured: false, error: 'Facebook chưa được kết nối' });

  const days = Math.min(90, Math.max(7, Number(new URL(request.url).searchParams.get('days')) || 30));
  const until = Math.floor(Date.now() / 1000);
  const since = until - days * 24 * 60 * 60;
  const base = `https://graph.facebook.com/${GRAPH_VERSION}`;

  try {
    const insightsUrl = new URL(`${base}/${credentials.pageId}/insights`);
    insightsUrl.searchParams.set('metric', 'page_impressions,page_engaged_users,page_post_engagements');
    insightsUrl.searchParams.set('period', 'day');
    insightsUrl.searchParams.set('since', String(since));
    insightsUrl.searchParams.set('until', String(until));
    insightsUrl.searchParams.set('access_token', credentials.token);

    const postsUrl = new URL(`${base}/${credentials.pageId}/posts`);
    postsUrl.searchParams.set('fields', 'id,message,created_time,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)');
    postsUrl.searchParams.set('since', String(since));
    postsUrl.searchParams.set('until', String(until));
    postsUrl.searchParams.set('limit', '50');
    postsUrl.searchParams.set('access_token', credentials.token);

    const [insightsResponse, postsResponse] = await Promise.all([fetch(insightsUrl), fetch(postsUrl)]);
    const insights = await insightsResponse.json().catch(() => ({}));
    const posts = await postsResponse.json().catch(() => ({}));
    if (!insightsResponse.ok || insights.error) throw new Error(insights.error?.message || 'Không thể tải Page Insights');
    if (!postsResponse.ok || posts.error) throw new Error(posts.error?.message || 'Không thể tải dữ liệu bài viết');

    const metricMap = Object.fromEntries((insights.data || []).map(item => [item.name, sumInsight(item.values)]));
    const topPosts = (posts.data || []).map(post => {
      const reactions = post.reactions?.summary?.total_count || 0;
      const comments = post.comments?.summary?.total_count || 0;
      const shares = post.shares?.count || 0;
      return { id: post.id, message: post.message || '(Bài viết không có text)', created_time: post.created_time, reactions, comments, shares, engagement: reactions + comments + shares };
    }).sort((a, b) => b.engagement - a.engagement).slice(0, 10);

    return NextResponse.json({ configured: true, days, metrics: metricMap, topPosts, syncedAt: new Date().toISOString() });
  } catch (error) {
    console.error('GET /api/analytics failed:', error);
    const userMessage = error.message?.startsWith('(#') ? error.message : 'Không thể tải dữ liệu Analytics.';
    return NextResponse.json({ configured: true, error: userMessage, metrics: {}, topPosts: [] }, { status: 502 });
  }
}
