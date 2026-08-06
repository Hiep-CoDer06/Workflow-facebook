import { NextResponse } from 'next/server';
import { createContentPipeline, getContentPipelines } from '@/lib/content-pipelines';
import { checkWorkspaceRole, getWorkspaceIdentity } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function GET(request) {
  try {
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    return NextResponse.json({ pipelines: await getContentPipelines(access.ownerKey) });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tải Facebook Pipeline.') }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const body = await request.json().catch(() => ({}));
    const ownerKey = access.email || 'local-owner';
    const pipeline = await createContentPipeline(ownerKey, access.email || ownerKey, body);
    return NextResponse.json({ pipeline }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo Facebook Pipeline.') }, { status: 500 });
  }
}
