import crypto from 'crypto';
import { analyzeAIContent, isOpenAIConfigured } from '@/lib/ai';
import { getAIScore, saveAIScore } from '@/lib/db-runtime';
import { getJsonSetting } from '@/lib/db-runtime';

function hashContent(content) {
  return crypto.createHash('sha256').update(String(content || '').trim()).digest('hex');
}

export async function scoreContentWithAI({ content, ownerKey = 'local-owner', force = false }) {
  const contentHash = hashContent(content);
  if (!force) {
    const cached = await getAIScore(ownerKey, contentHash);
    if (cached) return { ...cached.score, cached: true, contentHash };
  }
  if (!await isOpenAIConfigured(ownerKey)) return { available: false, contentHash };
  const profile = await getJsonSetting('brand_profile', {}, ownerKey);
  const brandVoice = [profile.voice, profile.audience, profile.preferredWords, profile.forbiddenWords].filter(Boolean).join('. ');
  const score = await analyzeAIContent({ content, brandVoice, ownerKey });
  await saveAIScore({ ownerKey, contentHash, score });
  return { ...score, cached: false, contentHash };
}
