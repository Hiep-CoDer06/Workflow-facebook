import { NextResponse } from 'next/server';
import { duplicateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function POST(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const ownerKey = access.email || 'local-owner';
    const pipeline = await duplicateContentPipeline(ownerKey, id, access.email || ownerKey);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    return NextResponse.json({ pipeline }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể nhân bản pipeline.') }, { status: 500 });
  }
}
