import { NextResponse } from 'next/server';
import { checkWorkspaceAccess } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';
import { pollVeoGeneration, startVeoGeneration } from '@/lib/veo';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const ownerKey = access.email || 'local-owner';
    const rate = checkRateLimit(`veo:${ownerKey}`, { limit: 5, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Tạm thời giới hạn số lượt tạo video. Vui lòng thử lại sau.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
    const { prompt, aspectRatio, duration } = await request.json().catch(() => ({}));
    if (!prompt?.trim()) return NextResponse.json({ error: 'Vui lòng nhập mô tả video.' }, { status: 400 });
    return NextResponse.json(await startVeoGeneration({ prompt: prompt.trim().slice(0, 5000), aspectRatio, duration, ownerKey }));
  } catch (error) {
    console.error('POST /api/veo failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo video lúc này.') }, { status: error.code === 'VEO_NOT_CONFIGURED' ? 400 : (error.status || 500) });
  }
}

export async function GET(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const operationName = new URL(request.url).searchParams.get('operation');
    if (!operationName || operationName.length > 500 || operationName.includes('://')) return NextResponse.json({ error: 'Thiếu operation hợp lệ.' }, { status: 400 });
    const result = await pollVeoGeneration(operationName, access.email || 'local-owner');
    return NextResponse.json({ done: result.done, videoUrl: result.videoUri || null });
  } catch (error) {
    console.error('GET /api/veo failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể kiểm tra tiến trình video.') }, { status: error.code === 'VEO_NOT_CONFIGURED' ? 400 : (error.status || 500) });
  }
}
