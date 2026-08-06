import { NextResponse } from 'next/server';
import { addAuditLog, getJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceAccess } from '@/lib/identity';
import { generateAIContent, isOpenAIConfigured } from '@/lib/ai';
import { checkRateLimit } from '@/lib/rateLimit';

const CONTENT_PILLARS = [
  ['Giá trị', 'Chia sẻ một hướng dẫn ngắn giúp khách hàng giải quyết vấn đề.'],
  ['Câu chuyện', 'Kể một câu chuyện thật phía sau thương hiệu hoặc sản phẩm.'],
  ['Tương tác', 'Đặt một câu hỏi dễ trả lời để kích hoạt bình luận tự nhiên.'],
  ['Bằng chứng', 'Chia sẻ kết quả, phản hồi hoặc quy trình tạo ra sản phẩm.'],
  ['Chuyển đổi', 'Giới thiệu một lợi ích rõ ràng kèm CTA phù hợp.'],
];

function buildFallbackPlan(objective, days, tone, profile) {
  const count = days <= 7 ? 5 : days <= 14 ? 7 : 10;
  return CONTENT_PILLARS.slice(0, count).map(([pillar, direction], index) => ({
    id: `idea-${index + 1}`,
    pillar,
    title: `${pillar}: ${objective}`,
    brief: `${direction} Mục tiêu: ${objective}. Giọng điệu: ${tone || profile.voice || 'tự nhiên'}.`,
    suggestedDay: index + 1,
  }));
}

export async function POST(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const rate = checkRateLimit(`autopilot:${access.email || 'local'}`, { limit: 5, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'Autopilot đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.' }, { status: 429 });
  try {
    const data = await request.json().catch(() => ({}));
    const objective = String(data.objective || '').trim().slice(0, 300);
    const days = Math.min(30, Math.max(7, Number(data.days) || 7));
    if (!objective) return NextResponse.json({ error: 'Hãy nhập mục tiêu cho Autopilot.' }, { status: 400 });
    const profile = await getJsonSetting('brand_profile', {}, access.email || 'local-owner');
    const tone = String(data.tone || profile.voice || '').trim();
    let ideas = buildFallbackPlan(objective, days, tone, profile);

    // Use AI for a small, bounded set when configured; fallback remains available offline.
    if (await isOpenAIConfigured(access.email || 'local-owner')) {
      const aiIdeas = [];
      for (const idea of ideas.slice(0, 3)) {
        try {
          const result = await generateAIContent({ topic: `${idea.title}. ${idea.brief}`, tone, platform: 'Facebook', language: 'tiếng Việt', ownerKey: access.email || 'local-owner' });
          aiIdeas.push({ ...idea, content: result.content, ai: true });
        } catch {
          aiIdeas.push(idea);
        }
      }
      ideas = ideas.map(idea => aiIdeas.find(item => item.id === idea.id) || idea);
    }
    const plan = { objective, days, tone, strategy: `Tập trung vào ${objective}, phân bổ nội dung theo các trụ cột để vừa tạo giá trị vừa có chuyển đổi.`, ideas };
    await addAuditLog({ action: 'generated', entity: 'autopilot_plan', actorEmail: access.email, ownerKey: access.email || 'local-owner', details: { objective, days, ai: await isOpenAIConfigured(access.email || 'local-owner') } });
    return NextResponse.json(plan);
  } catch (error) {
    console.error('POST /api/autopilot failed:', error);
    return NextResponse.json({ error: 'Không thể tạo kế hoạch Autopilot.' }, { status: 500 });
  }
}
