import { NextResponse } from 'next/server';
import { readSheet, updateSheetRow } from '@/lib/google';
import { listDriveFiles, deleteDriveFile } from '@/lib/google';
import { getFacebookCredentials, publishToFacebook } from '@/lib/facebook';
import { checkWorkspaceAccess, checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

function isPending(row) {
  return ['Chờ đăng', 'chờ đăng', 'pending'].includes(row.status);
}

async function postSingleRow(row, deleteAfterPost = false, ownerKey = 'local-owner') {
  const content = row.content;
  if (!content) {
    await updateSheetRow(row.rowIndex, 'Lỗi - Thiếu nội dung', '', ownerKey);
    return { rowIndex: row.rowIndex, error: 'Thiếu nội dung', posted: false };
  }
  await updateSheetRow(row.rowIndex, 'Đang đăng...', '', ownerKey);
  try {
    let driveFiles = [];
    try { driveFiles = await listDriveFiles(undefined, ownerKey); } catch {}
    if (driveFiles.length > 0) {
      const mediaFile = driveFiles[0];
      const result = await publishToFacebook({ content, driveFileId: mediaFile.id, ownerKey });
      if (deleteAfterPost) {
        try { await deleteDriveFile(mediaFile.id, ownerKey); } catch {}
      }
      await updateSheetRow(row.rowIndex, 'Đã đăng', result.postLink || '', ownerKey);
      return { rowIndex: row.rowIndex, posted: true, fb_post_id: result.fbPostId, post_link: result.postLink, had_media: true };
    }
    const result = await publishToFacebook({ content, ownerKey });
    await updateSheetRow(row.rowIndex, 'Đã đăng', result.postLink || '', ownerKey);
    return { rowIndex: row.rowIndex, posted: true, fb_post_id: result.fbPostId, post_link: result.postLink, had_media: false };
  } catch (error) {
    try { await updateSheetRow(row.rowIndex, 'Lỗi', error.message, ownerKey); } catch (sheetError) { console.error('Could not update Sheet after auto-post failure:', sheetError); }
    return { rowIndex: row.rowIndex, error: error.message, posted: false };
  }
}

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'reviewer']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const rate = checkRateLimit(`autopost:${access.email || 'local'}`, { limit: 3, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'Tạm thời giới hạn số lượt auto-post. Vui lòng thử lại sau.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
  try {
    const ownerKey = access.email || 'local-owner';
    if (!await getFacebookCredentials(ownerKey)) return NextResponse.json({ error: 'Chưa kết nối Facebook cho tài khoản này.' }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const { mode, rowIndex, deleteAfterPost } = body;
    const rows = await readSheet(ownerKey);
    if (mode === 'post-single' && rowIndex) {
      const row = rows.find(item => item.rowIndex === rowIndex);
      if (!row) return NextResponse.json({ error: 'Không tìm thấy row.' }, { status: 404 });
      return NextResponse.json(await postSingleRow(row, deleteAfterPost, ownerKey));
    }
    if (mode === 'post-next') {
      const row = rows.find(isPending);
      if (!row) return NextResponse.json({ message: 'Không có bài nào đang chờ đăng', posted: false });
      return NextResponse.json(await postSingleRow(row, deleteAfterPost, ownerKey));
    }
    if (mode === 'post-all') {
      const pendingRows = rows.filter(isPending);
      const results = [];
      for (const row of pendingRows) {
        if (results.length > 0) await new Promise(resolve => setTimeout(resolve, 5000));
        results.push(await postSingleRow(row, deleteAfterPost, ownerKey));
      }
      return NextResponse.json({ total: pendingRows.length, success: results.filter(item => item.posted).length, failed: results.filter(item => !item.posted).length, results });
    }
    return NextResponse.json({ error: 'mode phải là "post-single", "post-next", hoặc "post-all"' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Lỗi hệ thống auto-post.') }, { status: 500 });
  }
}

export async function GET(request) {
  const access = await checkWorkspaceAccess(request);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const ownerKey = access.email || 'local-owner';
    const rows = await readSheet(ownerKey);
    const pending = rows.filter(isPending);
    const posted = rows.filter(row => ['Đã đăng', 'đã đăng', 'published'].includes(row.status));
    const failed = rows.filter(row => String(row.status || '').toLowerCase().includes('lỗi') || row.status === 'failed');
    let driveFiles = [];
    try { driveFiles = await listDriveFiles(undefined, ownerKey); } catch {}
    return NextResponse.json({ totalRows: rows.length, pending: pending.length, posted: posted.length, failed: failed.length, driveMedia: driveFiles.length, pendingRows: pending });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tải thông tin auto-post.') }, { status: 500 });
  }
}
