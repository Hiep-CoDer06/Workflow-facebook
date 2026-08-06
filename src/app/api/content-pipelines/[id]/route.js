import { NextResponse } from 'next/server';
import { deleteContentPipeline, getContentPipeline, updateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole, getWorkspaceIdentity } from '@/lib/identity';
import { addAuditLog } from '@/lib/db-runtime';
import { safeErrorMessage } from '@/lib/rateLimit';

const ALLOWED = new Set(['name', 'status', 'currentStep', 'sourceContent', 'generatedContent', 'variants', 'selectedVariant', 'objective', 'tone', 'language', 'contentLength', 'postFormat', 'facebookPageId', 'scheduledAt', 'scheduledTimezone', 'linkUrl', 'cta', 'hashtags']);

export async function GET(request, { params }) {
  try {
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const pipeline = await getContentPipeline(access.ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    return NextResponse.json({ pipeline });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const patch = Object.fromEntries(Object.entries(body.patch || body).filter(([key]) => ALLOWED.has(key)));
    // Publish/schedule states can only be created by their dedicated endpoints.
    if (patch.status && !['draft', 'writing', 'review'].includes(patch.status)) delete patch.status;
    const pipeline = await updateContentPipeline(access.email || 'local-owner', id, patch, body.expectedVersion ?? null);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    return NextResponse.json({ pipeline });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể lưu thay đổi.') }, { status: error.status || 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const ownerKey = access.email || 'local-owner';
    const deleted = await deleteContentPipeline(ownerKey, id);
    if (!deleted) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    await addAuditLog({ action: 'deleted', entity: 'facebook_pipeline', entityId: id, actorEmail: access.email, ownerKey, details: {} });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể xóa pipeline.') }, { status: 500 });
  }
}
