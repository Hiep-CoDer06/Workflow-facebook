import { NextResponse } from 'next/server';
import { transformAIContent } from '@/lib/ai';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const rate = checkRateLimit(`ai-repurpose:${access.email || 'local'}`, { limit: 10, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Bạn đã dùng hết lượt chuyển đổi nội dung trong phút này.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
    const { content, format } = await request.json().catch(() => ({}));
    if (!content?.trim()) return NextResponse.json({ error: 'Cần có nội dung để chuyển đổi' }, { status: 400 });
    return NextResponse.json({ content: await transformAIContent({ content: content.trim(), format, ownerKey: access.email || 'local-owner' }) });
  } catch (error) {
    console.error('POST /api/ai/repurpose failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể chuyển đổi nội dung.') }, { status: 500 });
  }
}
