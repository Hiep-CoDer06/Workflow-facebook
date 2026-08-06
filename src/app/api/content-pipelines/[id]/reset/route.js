import { NextResponse } from 'next/server';
import { getContentPipeline, updateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole } from '@/lib/identity';
import { addAuditLog } from '@/lib/db-runtime';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function POST(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (body.confirm !== true) return NextResponse.json({ error: 'Cần xác nhận trước khi đặt lại dự án.' }, { status: 400 });
    const ownerKey = access.email || 'local-owner';
    const current = await getContentPipeline(ownerKey, id);
    if (!current) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    const pipeline = await updateContentPipeline(ownerKey, id, { status: 'draft', currentStep: 1, sourceContent: '', generatedContent: '', variants: [], selectedVariant: null, objective: 'awareness', tone: 'friendly', contentLength: 'medium', postFormat: 'text', facebookPageId: null, scheduledAt: null, linkUrl: '', cta: '', hashtags: '', media: [] }, body.expectedVersion ?? current.version);
    await addAuditLog({ action: 'reset', entity: 'facebook_pipeline', entityId: id, actorEmail: access.email, ownerKey, details: { preserved: 'media library and Facebook connection' } });
    return NextResponse.json({ pipeline });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể đặt lại pipeline.') }, { status: error.status || 500 });
  }
}
