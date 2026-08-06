import { downloadDriveFile } from '@/lib/google';
import { getConnection, getSetting, upsertConnection } from '@/lib/db-runtime';
import { decryptSecret } from '@/lib/secure';

const GRAPH_VERSION = 'v19.0';
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_GRAPH_ATTEMPTS = 2;

async function getStoredFacebookConnection(ownerKey) {
  const connection = await getConnection(ownerKey, 'facebook');
  if (!connection?.secret_encrypted) return null;
  try {
    const secret = JSON.parse(decryptSecret(connection.secret_encrypted) || '{}');
    const pageId = secret.selectedPageId || connection.metadata?.selectedPageId;
    const token = secret.pageTokens?.[pageId] || secret.pageToken;
    return { connection, secret, pageId, token };
  } catch {
    return null;
  }
}

export async function getFacebookCredentials(ownerKey = 'local-owner') {
  const stored = await getStoredFacebookConnection(ownerKey);
  if (stored?.pageId && stored?.token) return { pageId: stored.pageId, token: stored.token };
  if (process.env.WORKSPACE_ALLOWED_EMAILS && ownerKey !== 'local-owner') return null;
  const pageId = await getSetting('fb_page_id') || process.env.FB_PAGE_ID;
  const token = await getSetting('fb_page_access_token') || process.env.FB_PAGE_ACCESS_TOKEN;
  return pageId && token ? { pageId, token } : null;
}

async function getConfig(ownerKey) {
  const credentials = await getFacebookCredentials(ownerKey);
  if (!credentials) {
    const error = new Error('Facebook chưa được cấu hình. Vui lòng kiểm tra FB_PAGE_ID và FB_PAGE_ACCESS_TOKEN.');
    error.code = 'FACEBOOK_NOT_CONFIGURED';
    throw error;
  }
  return credentials;
}

export function isRetryableFacebookError(error) {
  return error?.code === 'FACEBOOK_TIMEOUT'
    || error?.code === 'ETIMEDOUT'
    || error?.code === 'ECONNRESET'
    || error?.status === 429
    || Number(error?.status) >= 500;
}

async function requestGraph(path, options = {}, { video = false } = {}) {
  for (let attempt = 1; attempt <= MAX_GRAPH_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`https://${video ? 'graph-video' : 'graph'}.facebook.com/${GRAPH_VERSION}/${path}`, {
        ...options,
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        const error = new Error(data.error?.message || `Facebook trả về lỗi HTTP ${response.status}`);
        error.code = data.error?.code || 'FACEBOOK_API_ERROR';
        error.status = response.status;
        throw error;
      }
      return data;
    } catch (caughtError) {
      const error = caughtError?.name === 'AbortError'
        ? Object.assign(new Error('Facebook không phản hồi trong thời gian cho phép. Vui lòng thử lại.'), { code: 'FACEBOOK_TIMEOUT', status: 504 })
        : caughtError;
      if (attempt >= MAX_GRAPH_ATTEMPTS || !isRetryableFacebookError(error)) throw error;
      await new Promise(resolve => setTimeout(resolve, 500 * attempt));
    } finally {
      clearTimeout(timeout);
    }
  }
}

export async function publishToFacebook({ content, mediaUrl, mediaType, driveFileId, ownerKey = 'local-owner' }) {
  const { pageId, token } = await getConfig(ownerKey);
  if (!content?.trim()) {
    const error = new Error('Nội dung bài viết không được để trống.');
    error.code = 'CONTENT_REQUIRED';
    throw error;
  }

  let data;
  if (driveFileId) {
    const file = await downloadDriveFile(driveFileId, ownerKey);
    const isVideo = file.mimeType?.startsWith('video/');
    const formData = new FormData();
    formData.append('source', new Blob([file.buffer], { type: file.mimeType }), file.fileName);
    formData.append(isVideo ? 'description' : 'message', content.trim());
    formData.append('access_token', token);
    data = await requestGraph(`${pageId}/${isVideo ? 'videos' : 'photos'}`, { method: 'POST', body: formData }, { video: isVideo });
  } else if (mediaType === 'photo' && mediaUrl) {
    data = await requestGraph(`${pageId}/photos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: mediaUrl, message: content.trim(), access_token: token }) });
  } else if (mediaType === 'video' && mediaUrl) {
    data = await requestGraph(`${pageId}/videos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file_url: mediaUrl, description: content.trim(), access_token: token }) }, { video: true });
  } else {
    data = await requestGraph(`${pageId}/feed`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: content.trim(), access_token: token }) });
  }

  const fbPostId = data.id || data.post_id;
  if (!fbPostId) {
    const error = new Error('Facebook không trả về mã bài đăng. Bài chưa được xác nhận là đã đăng.');
    error.code = 'FACEBOOK_MISSING_POST_ID';
    throw error;
  }
  return { fbPostId, postLink: `https://facebook.com/${fbPostId}` };
}

export async function getFacebookStatus(ownerKey = 'local-owner') {
  const credentials = await getFacebookCredentials(ownerKey);
  const pageId = credentials?.pageId || await getSetting('fb_page_id') || process.env.FB_PAGE_ID;
  const connection = await getConnection(ownerKey, 'facebook');
  const pageName = connection?.metadata?.selectedPageName || await getSetting('fb_page_name') || null;
  return {
    configured: Boolean(credentials),
    pageId: pageId ? `${pageId.slice(0, 4)}•••` : null,
    pageName,
  };
}

export async function getFacebookAccounts(ownerKey = 'local-owner') {
  return (await getConnection(ownerKey, 'facebook'))?.metadata?.accounts || [];
}

export async function getFacebookSelection(ownerKey = 'local-owner') {
  const connection = await getConnection(ownerKey, 'facebook');
  return { selectedPageId: connection?.metadata?.selectedPageId || null, selectedPageName: connection?.metadata?.selectedPageName || null };
}

export async function selectFacebookPage(ownerKey, pageId) {
  const stored = await getStoredFacebookConnection(ownerKey);
  if (!stored?.secret?.pageTokens?.[pageId]) throw new Error('Fanpage không thuộc tài khoản Facebook đã kết nối.');
  const account = stored.connection.metadata?.accounts?.find(item => item.id === pageId);
  return upsertConnection({
    ownerKey,
    provider: 'facebook',
    secretEncrypted: stored.connection.secret_encrypted,
    metadata: { ...stored.connection.metadata, selectedPageId: pageId, selectedPageName: account?.name || 'Facebook Page' },
  });
}
