import { NextResponse } from 'next/server';
import { getGoogleConfig, listDriveFiles } from '@/lib/google';
import { getContentPipeline, updateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole, getWorkspaceIdentity } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

function toMedia(file, current = {}) {
  return {
    id: String(file.id),
    name: String(file.name || 'Media'),
    thumbnail: file.thumbnail || null,
    mimeType: file.mimeType || null,
    size: Number(file.size) || 0,
    isVideo: Boolean(file.isVideo),
    altText: String(current.altText || '').slice(0, 500),
    caption: String(current.caption || '').slice(0, 500),
  };
}

export async function GET(request, { params }) {
  try {
    const access = await getWorkspaceIdentity(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const pipeline = await getContentPipeline(access.ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    const config = await getGoogleConfig(access.ownerKey);
    if (!config.folderId) return NextResponse.json({ error: 'Chưa kết nối Google Drive folder. Bạn vẫn có thể tiếp tục với bài viết văn bản.' }, { status: 400 });
    const files = await listDriveFiles(config.folderId, access.ownerKey);
    return NextResponse.json({ files, selected: pipeline.media });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tải thư viện media.') }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const ownerKey = access.email || 'local-owner';
    const pipeline = await getContentPipeline(ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    const config = await getGoogleConfig(ownerKey);
    if (!config.folderId) return NextResponse.json({ error: 'Chưa kết nối Google Drive folder.' }, { status: 400 });
    const files = await listDriveFiles(config.folderId, ownerKey);
    const file = files.find(item => String(item.id) === String(body.fileId));
    if (!file) return NextResponse.json({ error: 'Media không thuộc thư viện Google Drive của workspace này.' }, { status: 400 });
    const existing = pipeline.media.find(item => item.id === String(file.id));
    const media = existing ? pipeline.media.map(item => item.id === existing.id ? { ...toMedia(file, body), position: item.position } : item) : [...pipeline.media, { ...toMedia(file, body), position: pipeline.media.length }];
    const postFormat = media.length ? (media[0].isVideo ? 'video' : 'image') : 'text';
    const updated = await updateContentPipeline(ownerKey, id, { media, postFormat, currentStep: Math.max(3, pipeline.currentStep) }, body.expectedVersion ?? pipeline.version);
    return NextResponse.json({ pipeline: updated });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể thêm media.') }, { status: error.status || 500 });
  }
}
