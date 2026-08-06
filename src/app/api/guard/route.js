import { NextResponse } from 'next/server';
import { getAllPosts } from '@/lib/db-runtime';
import { evaluateContent } from '@/lib/contentGuard';
import { scoreContent } from '@/lib/contentIntelligence';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const data = await request.json().catch(() => ({}));
    const result = evaluateContent({
      content: data.content,
      existingPosts: await getAllPosts({ ownerKey: access.email || 'local-owner' }),
      scheduledAt: data.scheduled_at,
      mediaType: data.media_type,
    });
    return NextResponse.json({ ...result, quality: scoreContent(data.content || '') });
  } catch (error) {
    console.error('POST /api/guard failed:', error);
    return NextResponse.json({ error: 'Không thể kiểm tra nội dung an toàn.' }, { status: 500 });
  }
}
