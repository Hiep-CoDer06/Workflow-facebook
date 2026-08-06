import { NextResponse } from 'next/server';
import { createFeedback } from '@/lib/db-runtime';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(request) {
  const rate = checkRateLimit('feedback', { limit: 5, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'Bạn gửi feedback hơi nhanh. Vui lòng thử lại sau.' }, { status: 429 });
  try {
    const data = await request.json().catch(() => ({}));
    const message = String(data.message || '').trim().slice(0, 2000);
    const rating = Math.min(5, Math.max(1, Number(data.rating) || 5));
    if (message.length < 10) return NextResponse.json({ error: 'Feedback cần ít nhất 10 ký tự.' }, { status: 400 });
    return NextResponse.json({ success: true, feedback: await createFeedback({ email: String(data.email || '').trim().slice(0, 160) || null, rating, message }) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/feedback failed:', error);
    return NextResponse.json({ error: 'Không thể lưu feedback.' }, { status: 500 });
  }
}
