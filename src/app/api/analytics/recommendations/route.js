import { NextResponse } from 'next/server';
import { getAllPosts } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const posts = await getAllPosts({ platform: 'facebook', ownerKey: access.email || 'local-owner' });
    const published = posts.filter(post => post.status === 'published');
    const scheduled = posts.filter(post => post.status === 'scheduled');
    const aiCount = posts.filter(post => post.ai_generated === 1).length;
    const withMedia = posts.filter(post => post.media_type && post.media_type !== 'none').length;
    const recommendations = [];
    if (!published.length) recommendations.push({ tone: 'info', title: 'Tạo dữ liệu đầu tiên', detail: 'Hãy đăng 3–5 bài thuộc các trụ cột khác nhau trước khi đánh giá hiệu quả.' });
    if (scheduled.length < 3) recommendations.push({ tone: 'amber', title: 'Giữ nhịp đăng ổn định', detail: 'Nên duy trì ít nhất 3 bài đã lên lịch để Page không bị ngắt quãng.' });
    if (posts.length && withMedia / posts.length < 0.5) recommendations.push({ tone: 'violet', title: 'Tăng tỷ lệ nội dung trực quan', detail: 'Thêm ảnh hoặc video cho các bài quan trọng để tạo điểm dừng khi người dùng lướt Feed.' });
    if (posts.length && aiCount === posts.length) recommendations.push({ tone: 'blue', title: 'Thêm góc nhìn riêng', detail: 'AI có thể tạo bản nháp, nhưng nên thêm ví dụ, số liệu hoặc trải nghiệm thật của thương hiệu.' });
    if (!recommendations.length) recommendations.push({ tone: 'green', title: 'Pipeline đang cân bằng', detail: 'Tiếp tục thử nghiệm hook và CTA, sau đó so sánh kết quả theo từng trụ cột nội dung.' });
    return NextResponse.json({ recommendations, sampleSize: posts.length, published: published.length, scheduled: scheduled.length });
  } catch (error) {
    console.error('GET /api/analytics/recommendations failed:', error);
    return NextResponse.json({ recommendations: [], sampleSize: 0 }, { status: 500 });
  }
}
