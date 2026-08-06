import { NextResponse } from 'next/server';
import { getAllPosts } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

const DEFAULT_SLOTS = [
  { time: '08:30', reason: 'Bắt đầu ngày làm việc, phù hợp nội dung hướng dẫn.' },
  { time: '12:15', reason: 'Khung nghỉ trưa, phù hợp nội dung ngắn và dễ đọc.' },
  { time: '20:30', reason: 'Khung buổi tối, phù hợp câu chuyện và nội dung tương tác.' },
];

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const posts = (await getAllPosts({ platform: 'facebook', ownerKey: access.email || 'local-owner' })).filter(post => post.scheduled_at || post.published_at);
    const hourCounts = {};
    posts.forEach(post => {
      const source = post.published_at || post.scheduled_at;
      const date = new Date(String(source).replace(' ', 'T'));
      if (!Number.isNaN(date.getTime())) hourCounts[date.getHours()] = (hourCounts[date.getHours()] || 0) + 1;
    });
    const learned = Object.entries(hourCounts).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([hour, count]) => ({
      time: `${String(hour).padStart(2, '0')}:00`,
      reason: `Khung này đang có ${count} bài trong dữ liệu workspace. Hãy theo dõi tương tác để xác nhận.`,
    }));
    return NextResponse.json({ slots: learned.length ? learned : DEFAULT_SLOTS, sampleSize: posts.length, source: learned.length ? 'workspace' : 'baseline' });
  } catch (error) {
    console.error('GET /api/calendar/suggestions failed:', error);
    return NextResponse.json({ slots: DEFAULT_SLOTS, sampleSize: 0, source: 'baseline' });
  }
}
