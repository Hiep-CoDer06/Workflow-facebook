import { NextResponse } from 'next/server';
import { generateAIVariants } from '@/lib/ai';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const rate = checkRateLimit(`ai-variants:${access.email || 'local'}`, { limit: 10, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Bạn đã dùng hết lượt tạo biến thể trong phút này.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
    const { content, count = 3 } = await request.json().catch(() => ({}));
    if (!content?.trim()) return NextResponse.json({ error: 'Cần có nội dung để tạo biến thể' }, { status: 400 });
    const variants = await generateAIVariants({ content: content.trim(), count: Math.min(3, Math.max(2, Number(count) || 3)), ownerKey: access.email || 'local-owner' });
    return NextResponse.json({ variants });
  } catch (error) {
    console.error('POST /api/ai/variants failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo biến thể.') }, { status: 500 });
  }
}
