import { NextResponse } from 'next/server';
import { appendSheetRow, getGoogleConfig, readSheet, updateSheetRow } from '@/lib/google';
import { checkWorkspaceAccess, checkWorkspaceRole } from '@/lib/identity';
import { safeErrorMessage } from '@/lib/rateLimit';

export async function GET(request) {
  try {
    const access = await checkWorkspaceAccess(request);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const config = await getGoogleConfig(access.email || 'local-owner');
    if (!config.connected || !config.sheetId) return NextResponse.json({ error: 'Chưa kết nối Google hoặc chưa cấu hình Google Sheet ID cho tài khoản này.' }, { status: 400 });
    return NextResponse.json(await readSheet(access.email || 'local-owner'));
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể truy cập Google Sheets.') }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const data = await request.json().catch(() => ({}));
    const ownerKey = access.email || 'local-owner';
    if (data.action === 'update' && data.rowIndex) {
      await updateSheetRow(data.rowIndex, data.status, data.postLink || '', ownerKey);
      return NextResponse.json({ success: true });
    }
    if (data.action === 'append') {
      await appendSheetRow(data, ownerKey);
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ error: 'action phải là "update" hoặc "append"' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể truy cập Google Sheets.') }, { status: 500 });
  }
}
