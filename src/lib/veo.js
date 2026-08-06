import { getConnection } from '@/lib/db-runtime';
import { decryptSecret } from '@/lib/secure';

const VEO_MODEL = 'veo-3.1-generate-preview';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export async function getGeminiKey(ownerKey = 'local-owner') {
  const connection = await getConnection(ownerKey, 'gemini');
  return decryptSecret(connection?.secret_encrypted)
    || (!process.env.WORKSPACE_ALLOWED_EMAILS || ownerKey === 'local-owner' ? process.env.GEMINI_API_KEY : null)
    || null;
}

export async function isGeminiConfigured(ownerKey = 'local-owner') {
  return Boolean(await getGeminiKey(ownerKey));
}

export async function startVeoGeneration({ prompt, aspectRatio = '9:16', duration = 8, ownerKey = 'local-owner' }) {
  const apiKey = await getGeminiKey(ownerKey);
  if (!apiKey) {
    const error = new Error('Chưa kết nối Gemini/Veo cho tài khoản này.');
    error.code = 'VEO_NOT_CONFIGURED';
    throw error;
  }
  const response = await fetch(`${API_BASE}/models/${VEO_MODEL}:predictLongRunning`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ instances: [{ prompt }], parameters: { aspectRatio, durationSeconds: duration, personGeneration: 'allow_all' } }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.message || 'Lỗi Veo API');
    error.status = response.status;
    throw error;
  }
  return { operationName: data.name, status: 'generating' };
}

export async function pollVeoGeneration(operationName, ownerKey = 'local-owner') {
  const apiKey = await getGeminiKey(ownerKey);
  if (!apiKey) {
    const error = new Error('Chưa kết nối Gemini/Veo cho tài khoản này.');
    error.code = 'VEO_NOT_CONFIGURED';
    throw error;
  }
  const response = await fetch(`${API_BASE}/${operationName}`, { headers: { 'x-goog-api-key': apiKey } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error?.message || 'Không thể kiểm tra tiến trình Veo.');
  const videoUri = data.response?.predictions?.[0]?.videoUri || data.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri || null;
  return { done: Boolean(data.done), videoUri, raw: data };
}

export async function downloadVeoVideo(videoUri, ownerKey = 'local-owner') {
  const apiKey = await getGeminiKey(ownerKey);
  if (!apiKey || !videoUri) throw new Error('Thiếu video URI hoặc Gemini key.');
  const response = await fetch(videoUri, { headers: { 'x-goog-api-key': apiKey } });
  if (!response.ok) throw new Error(`Không thể tải video Veo (HTTP ${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}
