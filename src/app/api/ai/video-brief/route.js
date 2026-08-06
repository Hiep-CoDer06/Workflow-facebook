import { NextResponse } from 'next/server';
import { generateAIVideoBrief } from '@/lib/ai';
import { getJsonSetting } from '@/lib/db-runtime';
import { checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor', 'reviewer']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
  const rate = checkRateLimit(`video-brief:${ownerKey}`, { limit: 8, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'AI đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.' }, { status: 429 });
  try {
    const body = await request.json().catch(() => ({}));
    const topic = String(body.topic || '').trim();
    if (topic.length < 10) return NextResponse.json({ error: 'Hãy nhập chủ đề hoặc yêu cầu dài hơn 10 ký tự.' }, { status: 400 });
    const profile = await getJsonSetting('brand_profile', {}, ownerKey);
    const brief = await generateAIVideoBrief({
      topic,
      duration: Math.min(180, Math.max(15, Number(body.duration) || 45)),
      aspectRatio: ['9:16', '16:9', '1:1'].includes(body.aspectRatio) ? body.aspectRatio : '9:16',
      language: String(body.language || 'tiếng Việt').slice(0, 80),
      brandVoice: String(profile.voice || '').slice(0, 500),
      ownerKey,
    });
    return NextResponse.json({ brief, model: 'gpt-4o-mini' });
  } catch (error) {
    console.error('POST /api/ai/video-brief failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo AI Video Brief.') }, { status: 500 });
  }
}
