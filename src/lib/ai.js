import { getConnection } from '@/lib/db-runtime';
import { decryptSecret } from '@/lib/secure';

const REQUEST_TIMEOUT_MS = 45_000;

export async function getOpenAIKey(ownerKey = 'local-owner') {
  const connection = await getConnection(ownerKey, 'openai');
  return decryptSecret(connection?.secret_encrypted)
    || (!process.env.WORKSPACE_ALLOWED_EMAILS || ownerKey === 'local-owner' ? process.env.OPENAI_API_KEY : null)
    || null;
}

export async function isOpenAIConfigured(ownerKey = 'local-owner') {
  return Boolean(await getOpenAIKey(ownerKey));
}

async function callOpenAI(messages, { temperature = 0.7, maxTokens = 1200, ownerKey = 'local-owner' } = {}) {
  const apiKey = await getOpenAIKey(ownerKey);
  if (!apiKey) throw new Error('Chưa kết nối OpenAI cho tài khoản này.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({ model: 'gpt-4o-mini', messages, temperature, max_tokens: maxTokens }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || 'Lỗi OpenAI API');
    return data.choices?.[0]?.message?.content || '';
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('OpenAI không phản hồi trong thời gian cho phép. Vui lòng thử lại.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function parseJson(raw) {
  return JSON.parse(String(raw || '').replace(/^```json\s*|\s*```$/g, '').trim());
}

export async function generateAIContent({ topic, tone, platform = 'Facebook', language = 'tiếng Việt', ownerKey = 'local-owner' }) {
  const raw = await callOpenAI([
    { role: 'system', content: `Bạn là chuyên gia content marketing cho mạng xã hội. Viết bài đăng ${platform} bằng ${language}. Tone: ${tone || 'chuyên nghiệp, thân thiện'}. Mở đầu thu hút, nội dung có giá trị, CTA cuối bài, emoji phù hợp, 3-5 hashtag, độ dài 150-300 từ.` },
    { role: 'user', content: `Viết bài đăng về chủ đề: ${topic}` },
  ], { temperature: 0.8, maxTokens: 1000, ownerKey });
  return { content: raw, model: 'gpt-4o-mini' };
}

export async function generateAIVideoBrief({ topic, duration = 45, aspectRatio = '9:16', language = 'tiếng Việt', ownerKey = 'local-owner', brandVoice = '' }) {
  const raw = await callOpenAI([
    { role: 'system', content: `Bạn là đạo diễn nội dung short-form. Trả về đúng JSON, không markdown, schema gồm title, hook, script, caption, hashtags[], scenes[] với order/durationSeconds/visual/voiceover/onScreenText, editPlan với removeSilence/subtitleStyle/musicMood/transition. Ngôn ngữ ${language}, tỉ lệ ${aspectRatio}, thời lượng ${duration} giây, giọng thương hiệu ${brandVoice || 'rõ ràng, gần gũi, hữu ích'}. Không bịa số liệu hoặc dùng claim tuyệt đối.` },
    { role: 'user', content: String(topic || '').slice(0, 5000) },
  ], { temperature: 0.75, maxTokens: 2400, ownerKey });
  try {
    const parsed = parseJson(raw);
    return {
      title: String(parsed.title || '').slice(0, 180),
      hook: String(parsed.hook || '').slice(0, 500),
      script: String(parsed.script || '').slice(0, 8000),
      caption: String(parsed.caption || '').slice(0, 5000),
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 12).map(item => String(item).slice(0, 60)) : [],
      scenes: Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, 20).map((scene, index) => ({ order: Number(scene.order) || index + 1, durationSeconds: Math.min(60, Math.max(1, Number(scene.durationSeconds) || 5)), visual: String(scene.visual || '').slice(0, 600), voiceover: String(scene.voiceover || '').slice(0, 1000), onScreenText: String(scene.onScreenText || '').slice(0, 180) })) : [],
      editPlan: { removeSilence: parsed.editPlan?.removeSilence !== false, subtitleStyle: String(parsed.editPlan?.subtitleStyle || 'high-contrast').slice(0, 100), musicMood: String(parsed.editPlan?.musicMood || 'nhẹ, tích cực').slice(0, 100), transition: String(parsed.editPlan?.transition || 'cut').slice(0, 100) },
    };
  } catch {
    throw new Error('AI trả về brief không đúng định dạng. Vui lòng thử lại.');
  }
}

export async function generateAIAutoEditPlan({ transcript, sourceDuration = 0, targetDuration = 45, targetCount = 5, aspectRatio = '9:16', language = 'tiếng Việt', ownerKey = 'local-owner', instructions = '' }) {
  const raw = await callOpenAI([
    { role: 'system', content: `Bạn là AI video editor chuyên làm Shorts/Reels. Trả về đúng JSON, không markdown, gồm summary, highlights[] (id/start/end/score/reason/hook/transcriptExcerpt), variants[] (id/title/segmentIds/durationSeconds/visualStyle/caption/musicMood/broll[]), operations (removeSilence/removeFillers/cutOnBeat/transitions/autoZoom/faceCentering/stabilize/brightness/denoise/voiceClarity/normalizeAudio), audioPlan, subtitlePlan và renderNotes[]. Nguồn dài ${sourceDuration || 'chưa biết'} giây; tạo ${targetCount} variant khoảng ${targetDuration} giây; tỉ lệ ${aspectRatio}; ngôn ngữ ${language}. Chỉ dùng timestamp có trong transcript. Nếu transcript không có timestamp, ước lượng theo thứ tự và ghi chú cần review. Không tạo đoạn vượt sourceDuration nếu biết.` },
    { role: 'user', content: `Transcript:\n${String(transcript || '').slice(0, 30_000)}\n\nYêu cầu thêm:\n${String(instructions || '').slice(0, 2_000)}` },
  ], { temperature: 0.25, maxTokens: 3600, ownerKey });
  try {
    const parsed = parseJson(raw);
    const maxDuration = Math.max(1, Number(sourceDuration) || 86_400);
    const cleanTime = value => Math.min(maxDuration, Math.max(0, Number(value) || 0));
    const highlights = Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 24).map((item, index) => {
      const start = cleanTime(item.start);
      const end = Math.min(maxDuration, Math.max(start + 0.5, Math.min(maxDuration, Number(item.end) || start + targetDuration)));
      return { id: String(item.id || `h${index + 1}`).slice(0, 30), start, end, score: Math.min(1, Math.max(0, Number(item.score) || 0)), reason: String(item.reason || '').slice(0, 500), hook: String(item.hook || '').slice(0, 300), transcriptExcerpt: String(item.transcriptExcerpt || '').slice(0, 800) };
    }).filter(item => item.end > item.start) : [];
    const validIds = new Set(highlights.map(item => item.id));
    const variants = Array.isArray(parsed.variants) ? parsed.variants.slice(0, 5).map((item, index) => ({
      id: String(item.id || `v${index + 1}`).slice(0, 30), title: String(item.title || `Short ${index + 1}`).slice(0, 120), segmentIds: Array.isArray(item.segmentIds) ? item.segmentIds.map(String).filter(id => validIds.has(id)).slice(0, 8) : [], durationSeconds: Math.min(180, Math.max(5, Number(item.durationSeconds) || targetDuration)), visualStyle: String(item.visualStyle || 'clean talking-head').slice(0, 160), caption: String(item.caption || '').slice(0, 2_000), musicMood: String(item.musicMood || 'nhẹ, tích cực').slice(0, 120), broll: Array.isArray(item.broll) ? item.broll.slice(0, 12).map(broll => ({ atSecond: Math.max(0, Number(broll.atSecond) || 0), type: broll.type === 'video' ? 'video' : 'image', prompt: String(broll.prompt || '').slice(0, 300) })) : [],
    })) : [];
    return {
      summary: String(parsed.summary || '').slice(0, 1_000), highlights, variants,
      operations: { removeSilence: parsed.operations?.removeSilence !== false, removeFillers: parsed.operations?.removeFillers !== false, cutOnBeat: Boolean(parsed.operations?.cutOnBeat), transitions: String(parsed.operations?.transitions || 'hard cut').slice(0, 120), autoZoom: ['speaker', 'none'].includes(parsed.operations?.autoZoom) ? parsed.operations.autoZoom : 'speaker', faceCentering: parsed.operations?.faceCentering !== false, stabilize: parsed.operations?.stabilize !== false, brightness: String(parsed.operations?.brightness || 'auto').slice(0, 80), denoise: parsed.operations?.denoise !== false, voiceClarity: parsed.operations?.voiceClarity !== false, normalizeAudio: parsed.operations?.normalizeAudio !== false },
      audioPlan: { musicMood: String(parsed.audioPlan?.musicMood || 'nhẹ, tích cực').slice(0, 120), duckingDb: Math.min(0, Math.max(-30, Number(parsed.audioPlan?.duckingDb) || -12)), loudnessTarget: String(parsed.audioPlan?.loudnessTarget || '-14 LUFS').slice(0, 40) },
      subtitlePlan: { enabled: parsed.subtitlePlan?.enabled !== false, language: String(parsed.subtitlePlan?.language || language).slice(0, 80), style: String(parsed.subtitlePlan?.style || 'high-contrast').slice(0, 100), highlightWords: parsed.subtitlePlan?.highlightWords !== false },
      renderNotes: Array.isArray(parsed.renderNotes) ? parsed.renderNotes.slice(0, 8).map(String) : [],
    };
  } catch {
    throw new Error('AI trả về edit plan không đúng định dạng. Vui lòng thử lại.');
  }
}

export async function analyzeAIContent({ content, brandVoice = '', ownerKey = 'local-owner' }) {
  const raw = await callOpenAI([{ role: 'system', content: `Bạn là bộ kiểm duyệt nội dung Facebook. Chấm JSON gồm overall, brandVoice, sentiment (positive|neutral|negative), predictedEngagement, safe, reasons[], rewriteHint. Brand voice: ${brandVoice || 'thân thiện, rõ ràng, có ích'}.` }, { role: 'user', content: String(content || '').slice(0, 12000) }], { temperature: 0.2, maxTokens: 700, ownerKey });
  const parsed = parseJson(raw);
  return { overall: Math.min(100, Math.max(0, Number(parsed.overall) || 0)), brandVoice: Math.min(100, Math.max(0, Number(parsed.brandVoice) || 0)), sentiment: ['positive', 'neutral', 'negative'].includes(parsed.sentiment) ? parsed.sentiment : 'neutral', predictedEngagement: Math.min(100, Math.max(0, Number(parsed.predictedEngagement) || 0)), safe: parsed.safe !== false, reasons: Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 8).map(String) : [], rewriteHint: String(parsed.rewriteHint || '').slice(0, 500) };
}

export async function generateAIVariants({ content, count = 3, ownerKey = 'local-owner' }) {
  const raw = await callOpenAI([{ role: 'system', content: `Bạn là biên tập viên Facebook. Tạo đúng ${count} phiên bản khác nhau, mỗi bản có hook, CTA và hashtag. Chỉ trả JSON array.` }, { role: 'user', content }], { temperature: 0.9, maxTokens: 2200, ownerKey });
  try { const parsed = parseJson(raw); return Array.isArray(parsed) ? parsed.slice(0, count) : [raw]; } catch { return raw.split(/\n\s*\n/).filter(Boolean).slice(0, count); }
}

export async function transformAIContent({ content, format, ownerKey = 'local-owner' }) {
  const instructions = { short: 'Rút gọn thành bài Facebook 60-90 từ nhưng giữ ý chính và CTA.', story: 'Chuyển thành storytelling gần gũi, có mở đầu gây tò mò và kết thúc có CTA.', cta: 'Giữ nội dung chính nhưng viết lại CTA mạnh hơn, tự nhiên hơn.', ad: 'Chuyển thành nội dung quảng cáo Facebook ngắn gọn, rõ lợi ích và lời kêu gọi hành động.' };
  return callOpenAI([{ role: 'system', content: `Bạn là copywriter Facebook tiếng Việt. ${instructions[format] || instructions.short} Chỉ trả về nội dung hoàn chỉnh.` }, { role: 'user', content }], { temperature: 0.75, maxTokens: 1200, ownerKey });
}
