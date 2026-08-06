import { NextResponse } from 'next/server';
import { generateAIContent } from '@/lib/ai';
import { getJsonSetting } from '@/lib/db-runtime';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const rate = checkRateLimit(`ai-batch:${access.email || 'local'}`, { limit: 5, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Batch AI đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.' }, { status: 429 });
    const body = await request.json().catch(() => ({}));
    const topics = Array.isArray(body.topics)
      ? body.topics.map(topic => String(topic).trim()).filter(Boolean).slice(0, 5)
      : [];

    if (topics.length === 0) {
      return NextResponse.json({ error: 'Vui lòng nhập ít nhất một chủ đề' }, { status: 400 });
    }

    const profile = await getJsonSetting('brand_profile', {}, access.email || 'local-owner');
    const brandTone = [body.tone, profile.voice, profile.audience && `Khách hàng: ${profile.audience}`, profile.cta && `CTA: ${profile.cta}`].filter(Boolean).join('. ');
    const results = [];
    for (const topic of topics) {
      try {
        const result = await generateAIContent({
          topic,
          tone: brandTone,
          platform: 'Facebook',
          ownerKey: access.email || 'local-owner',
          language: 'tiếng Việt',
        });
        results.push({ topic, ...result, success: true });
      } catch (error) {
        results.push({ topic, success: false, error: error.message });
      }
    }

    return NextResponse.json({ results });
  } catch (error) {
    console.error('POST /api/ai/batch failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo nội dung hàng loạt.') }, { status: 500 });
  }
}
