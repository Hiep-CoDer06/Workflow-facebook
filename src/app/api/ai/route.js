import { NextResponse } from 'next/server';
import { generateAIContent } from '@/lib/ai';
import { getJsonSetting } from '@/lib/db-runtime';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const rate = checkRateLimit(`ai:${access.email || 'local'}`, { limit: 20, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'AI đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.' }, { status: 429 });
    const { topic, tone, platform, language } = await request.json().catch(() => ({}));

    if (!topic) {
      return NextResponse.json({ error: 'Vui lòng nhập chủ đề' }, { status: 400 });
    }

    const profile = await getJsonSetting('brand_profile', {}, access.email || 'local-owner');
    const brandContext = [profile.voice, profile.audience && `Khách hàng: ${profile.audience}`, profile.preferredWords && `Ưu tiên từ: ${profile.preferredWords}`, profile.forbiddenWords && `Tránh từ: ${profile.forbiddenWords}`, profile.cta && `CTA: ${profile.cta}`].filter(Boolean).join('. ');
    const result = await generateAIContent({ topic: topic.trim(), tone: [tone, brandContext].filter(Boolean).join('. '), platform, language, ownerKey: access.email || 'local-owner' });
    return NextResponse.json(result);
  } catch (error) {
    console.error('POST /api/ai failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo nội dung AI.') }, { status: 500 });
  }
}
