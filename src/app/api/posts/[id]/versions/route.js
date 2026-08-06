import { NextResponse } from 'next/server';
import { getPost, getPostVersions, getPublishAttempts } from '@/lib/db-runtime';
import { getWorkspaceIdentity } from '@/lib/identity';

export async function GET(request, { params }) {
  const { id } = await params;
  const access = await getWorkspaceIdentity(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const post = await getPost(id, access.ownerKey);
  if (!post) return NextResponse.json({ error: 'Không tìm thấy bài viết' }, { status: 404 });
  return NextResponse.json({
    versions: await getPostVersions(id),
    attempts: await getPublishAttempts(id),
  });
}
