import { NextResponse } from 'next/server';
import { getGoogleConfig, listDriveFiles, downloadDriveFile, deleteDriveFile } from '@/lib/google';
import { checkWorkspaceAccess, checkWorkspaceRole } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

// GET: List media files từ Google Drive folder
export async function GET(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { searchParams } = new URL(request.url);
    const folderId = searchParams.get('folderId') || (await getGoogleConfig(access.email || 'local-owner')).folderId;

    if (!folderId) {
      return NextResponse.json({ error: 'Chưa cấu hình GOOGLE_DRIVE_FOLDER_ID' }, { status: 500 });
    }

    const files = await listDriveFiles(folderId, access.email || 'local-owner');
    return NextResponse.json(files);
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể truy cập Google Drive.') }, { status: 500 });
  }
}

// POST: Download file từ Drive (trả về base64 hoặc redirect)
export async function POST(request) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const { fileId, action } = await request.json();

    if (!fileId) {
      return NextResponse.json({ error: 'fileId là bắt buộc' }, { status: 400 });
    }

    if (action === 'delete') {
      await deleteDriveFile(fileId, access.email || 'local-owner');
      return NextResponse.json({ success: true });
    }

    // Download file
    const file = await downloadDriveFile(fileId, access.email || 'local-owner');

    return NextResponse.json({
      fileName: file.fileName,
      mimeType: file.mimeType,
      size: file.size,
      // Trả về base64 để preview trên frontend
      base64: file.buffer.toString('base64'),
    });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể truy cập Google Drive.') }, { status: 500 });
  }
}
