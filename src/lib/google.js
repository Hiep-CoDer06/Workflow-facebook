import { google } from 'googleapis';
import { Readable } from 'stream';
import { getConnection } from '@/lib/db-runtime';
import { decryptSecret } from '@/lib/secure';

export function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/google/oauth/callback'
  );
}

export async function getGoogleConfig(ownerKey = 'local-owner') {
  const connection = await getConnection(ownerKey, 'google');
  const refreshToken = decryptSecret(connection?.secret_encrypted)
    || (!process.env.WORKSPACE_ALLOWED_EMAILS || ownerKey === 'local-owner' ? process.env.GOOGLE_REFRESH_TOKEN : null);
  const metadata = connection?.metadata || {};
  return {
    connected: Boolean(refreshToken),
    refreshToken,
    sheetId: metadata.sheetId || (!process.env.WORKSPACE_ALLOWED_EMAILS || ownerKey === 'local-owner' ? process.env.GOOGLE_SHEET_ID : null),
    sheetName: metadata.sheetName || process.env.GOOGLE_SHEET_NAME || 'Sheet1',
    folderId: metadata.folderId || (!process.env.WORKSPACE_ALLOWED_EMAILS || ownerKey === 'local-owner' ? process.env.GOOGLE_DRIVE_FOLDER_ID : null),
    email: metadata.email || null,
  };
}

async function getAuth(ownerKey) {
  const config = await getGoogleConfig(ownerKey);
  const auth = getOAuthClient();
  if (config.refreshToken) auth.setCredentials({ refresh_token: config.refreshToken });
  return { auth, config };
}

export async function readSheet(ownerKey = 'local-owner') {
  const { auth, config } = await getAuth(ownerKey);
  if (!config.sheetId) throw new Error('Chưa cấu hình Google Sheet ID cho tài khoản này.');
  const sheets = google.sheets({ version: 'v4', auth });
  const response = await sheets.spreadsheets.values.get({ spreadsheetId: config.sheetId, range: `${config.sheetName}!A:H` });
  const rows = response.data.values || [];
  if (rows.length <= 1) return [];
  return rows.slice(1).map((row, index) => ({ rowIndex: index + 2, stt: row[0] || '', topic: row[1] || '', tone: row[2] || '', content: row[3] || '', status: row[4] || '', postLink: row[5] || '', videoUrl: row[6] || '', automationNote: row[7] || '' }));
}

export async function updateSheetRow(rowIndex, status, postLink = '', ownerKey = 'local-owner', videoRef = undefined, note = undefined) {
  const { auth, config } = await getAuth(ownerKey);
  if (!config.sheetId) throw new Error('Chưa cấu hình Google Sheet ID cho tài khoản này.');
  const sheets = google.sheets({ version: 'v4', auth });
  const values = note !== undefined ? [[status, postLink, videoRef || '', note]] : (videoRef === undefined ? [[status, postLink]] : [[status, postLink, videoRef]]);
  const endColumn = note !== undefined ? 'H' : (videoRef === undefined ? 'F' : 'G');
  await sheets.spreadsheets.values.update({ spreadsheetId: config.sheetId, range: `${config.sheetName}!E${rowIndex}:${endColumn}${rowIndex}`, valueInputOption: 'USER_ENTERED', requestBody: { values } });
}

export async function appendSheetRow(data, ownerKey = 'local-owner') {
  const { auth, config } = await getAuth(ownerKey);
  if (!config.sheetId) throw new Error('Chưa cấu hình Google Sheet ID cho tài khoản này.');
  const sheets = google.sheets({ version: 'v4', auth });
  await sheets.spreadsheets.values.append({ spreadsheetId: config.sheetId, range: `${config.sheetName}!A:F`, valueInputOption: 'USER_ENTERED', insertDataOption: 'INSERT_ROWS', requestBody: { values: [[data.stt || '', data.topic || '', data.tone || '', data.content || '', data.status || 'Chờ đăng', data.postLink || '']] } });
}

export async function listDriveFiles(folderId, ownerKey = 'local-owner') {
  const { auth, config } = await getAuth(ownerKey);
  const folder = folderId || config.folderId;
  if (!folder) return [];
  const drive = google.drive({ version: 'v3', auth });
  const response = await drive.files.list({ q: `'${folder}' in parents and trashed = false and (mimeType contains 'image/' or mimeType contains 'video/')`, fields: 'files(id, name, mimeType, size, thumbnailLink, createdTime, webContentLink)', orderBy: 'createdTime desc', pageSize: 50 });
  return (response.data.files || []).map(file => ({ id: file.id, name: file.name, mimeType: file.mimeType, size: file.size, thumbnail: file.thumbnailLink, createdTime: file.createdTime, isVideo: file.mimeType?.startsWith('video/'), isImage: file.mimeType?.startsWith('image/') }));
}

export async function downloadDriveFile(fileId, ownerKey = 'local-owner') {
  const { auth } = await getAuth(ownerKey);
  const drive = google.drive({ version: 'v3', auth });
  const meta = await drive.files.get({ fileId, fields: 'name, mimeType, size' });
  const response = await drive.files.get({ fileId, alt: 'media' }, { responseType: 'arraybuffer' });
  return { buffer: Buffer.from(response.data), mimeType: meta.data.mimeType, fileName: meta.data.name, size: meta.data.size };
}

export async function deleteDriveFile(fileId, ownerKey = 'local-owner') {
  const { auth } = await getAuth(ownerKey);
  await google.drive({ version: 'v3', auth }).files.delete({ fileId });
}

export async function uploadDriveFile({ buffer, fileName, mimeType = 'video/mp4', ownerKey = 'local-owner' }) {
  const { auth, config } = await getAuth(ownerKey);
  if (!config.folderId) throw new Error('Chưa cấu hình Drive folder ID cho tài khoản này.');
  const drive = google.drive({ version: 'v3', auth });
  const response = await drive.files.create({
    requestBody: { name: fileName, parents: [config.folderId], mimeType },
    media: { mimeType, body: Readable.from(buffer) },
    fields: 'id,name,mimeType,size,webViewLink,webContentLink',
  });
  return response.data;
}

export async function checkGoogleConnection(ownerKey = 'local-owner') {
  try {
    const { auth, config } = await getAuth(ownerKey);
    if (!config.refreshToken) return { connected: false, error: 'Chưa kết nối Google.' };
    if (config.sheetId) await google.sheets({ version: 'v4', auth }).spreadsheets.get({ spreadsheetId: config.sheetId, fields: 'properties.title' });
    return { connected: true, email: config.email, sheetId: config.sheetId, folderId: config.folderId };
  } catch (error) {
    return { connected: false, error: error.message };
  }
}
