import { NextResponse } from 'next/server';
import { generateAIAutoEditPlan } from '@/lib/ai';
import { checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor', 'reviewer']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
  const rate = checkRateLimit(`video-edit-plan:${ownerKey}`, { limit: 6, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'AI đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.' }, { status: 429 });
  try {
    const body = await request.json().catch(() => ({}));
    const transcript = String(body.transcript || '').trim();
    if (transcript.length < 30) return NextResponse.json({ error: 'Hãy dán transcript hoặc kịch bản dài hơn 30 ký tự để AI chọn highlight.' }, { status: 400 });
    const plan = await generateAIAutoEditPlan({
      transcript,
      sourceDuration: Math.min(86_400, Math.max(0, Number(body.sourceDuration) || 0)),
      targetDuration: Math.min(180, Math.max(15, Number(body.targetDuration) || 45)),
      targetCount: Math.min(5, Math.max(1, Number(body.targetCount) || 5)),
      aspectRatio: ['9:16', '16:9', '1:1'].includes(body.aspectRatio) ? body.aspectRatio : '9:16',
      language: String(body.language || 'tiếng Việt').slice(0, 80),
      instructions: String(body.instructions || '').slice(0, 2_000),
      ownerKey,
    });
    return NextResponse.json({ plan, model: 'gpt-4o-mini' });
  } catch (error) {
    console.error('POST /api/ai/video-edit-plan failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo AI Auto Edit Plan.') }, { status: 500 });
  }
}
