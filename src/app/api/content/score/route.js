import { NextResponse } from 'next/server';
import { scoreContent } from '@/lib/contentIntelligence';
import { scoreContentWithAI } from '@/lib/aiQuality';
import { checkWorkspaceAccess } from '@/lib/identity';

export async function POST(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const data = await request.json().catch(() => ({}));
    const content = String(data.content || '').trim();
    if (!content) return NextResponse.json({ error: 'Cần có nội dung để chấm điểm.' }, { status: 400 });
    const result = scoreContent(content);
    if (data.ai === true) result.ai = await scoreContentWithAI({ content, ownerKey: access.email || 'local-owner' });
    return NextResponse.json(result);
  } catch (error) {
    console.error('POST /api/content/score failed:', error);
    return NextResponse.json({ error: 'Không thể chấm điểm nội dung.' }, { status: 500 });
  }
}
