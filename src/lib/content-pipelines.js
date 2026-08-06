import crypto from 'crypto';
import { getJsonSetting, setJsonSetting } from '@/lib/db-runtime';

const STORE_KEY = 'facebook_content_pipelines';
const MAX_PIPELINES = 250;
const STATUSES = new Set(['draft', 'writing', 'review', 'scheduled', 'publishing', 'published', 'failed']);
const FORMATS = new Set(['text', 'image', 'video']);
const TONES = new Set(['professional', 'friendly', 'youthful', 'persuasive', 'inspiring', 'brand']);
const OBJECTIVES = new Set(['awareness', 'engagement', 'product', 'leads', 'event', 'other']);

function text(value, max = 10_000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function date(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function safeMedia(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 10).map((item, index) => ({
    id: text(item.id, 300),
    name: text(item.name, 300),
    thumbnail: text(item.thumbnail, 2_000) || null,
    mimeType: text(item.mimeType, 150) || null,
    size: Math.max(0, Math.min(Number(item.size) || 0, 10_000_000_000)),
    isVideo: Boolean(item.isVideo),
    altText: text(item.altText, 500),
    caption: text(item.caption, 500),
    position: Number.isFinite(Number(item.position)) ? Number(item.position) : index,
  })).filter(item => item.id && item.name).sort((a, b) => a.position - b.position).map((item, index) => ({ ...item, position: index }));
}

function makePipeline(ownerKey, createdBy, input = {}) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    workspaceId: ownerKey,
    createdBy: createdBy || ownerKey,
    name: text(input.name, 180) || 'Pipeline Facebook mới',
    platform: 'facebook',
    status: 'draft',
    currentStep: 1,
    sourceContent: text(input.sourceContent, 12_000),
    generatedContent: '',
    variants: [],
    selectedVariant: null,
    objective: 'awareness',
    tone: 'friendly',
    language: 'vi',
    contentLength: 'medium',
    postFormat: 'text',
    facebookPageId: null,
    scheduledAt: null,
    scheduledTimezone: 'Asia/Ho_Chi_Minh',
    linkUrl: '',
    cta: '',
    hashtags: '',
    media: [],
    linkedPostId: null,
    publishedAt: null,
    externalPostId: null,
    failureReasonSafe: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

function normalizePipeline(item, ownerKey) {
  const base = makePipeline(ownerKey, item?.createdBy || ownerKey, item || {});
  return {
    ...base,
    ...item,
    id: text(item?.id, 100) || base.id,
    workspaceId: ownerKey,
    platform: 'facebook',
    name: text(item?.name, 180) || base.name,
    status: STATUSES.has(item?.status) ? item.status : 'draft',
    currentStep: Math.min(4, Math.max(1, Number(item?.currentStep) || 1)),
    sourceContent: text(item?.sourceContent, 12_000),
    generatedContent: text(item?.generatedContent, 20_000),
    variants: Array.isArray(item?.variants) ? item.variants.slice(0, 3).map(value => text(value, 20_000)).filter(Boolean) : [],
    selectedVariant: Number.isInteger(item?.selectedVariant) ? item.selectedVariant : null,
    objective: OBJECTIVES.has(item?.objective) ? item.objective : 'awareness',
    tone: TONES.has(item?.tone) ? item.tone : 'friendly',
    language: ['vi', 'en'].includes(item?.language) ? item.language : 'vi',
    contentLength: ['short', 'medium', 'long'].includes(item?.contentLength) ? item.contentLength : 'medium',
    postFormat: FORMATS.has(item?.postFormat) ? item.postFormat : 'text',
    facebookPageId: text(item?.facebookPageId, 300) || null,
    scheduledAt: date(item?.scheduledAt),
    scheduledTimezone: text(item?.scheduledTimezone, 100) || 'Asia/Ho_Chi_Minh',
    linkUrl: text(item?.linkUrl, 2_000),
    cta: text(item?.cta, 300),
    hashtags: text(item?.hashtags, 1_000),
    media: safeMedia(item?.media),
    linkedPostId: Number.isInteger(Number(item?.linkedPostId)) ? Number(item.linkedPostId) : null,
    publishedAt: date(item?.publishedAt),
    externalPostId: text(item?.externalPostId, 300) || null,
    failureReasonSafe: text(item?.failureReasonSafe, 500) || null,
    version: Math.max(1, Number(item?.version) || 1),
    createdAt: date(item?.createdAt) || base.createdAt,
    updatedAt: date(item?.updatedAt) || base.updatedAt,
  };
}

async function readStore(ownerKey) {
  const stored = await getJsonSetting(STORE_KEY, [], ownerKey);
  return Array.isArray(stored) ? stored.map(item => normalizePipeline(item, ownerKey)).slice(0, MAX_PIPELINES) : [];
}

async function writeStore(ownerKey, values) {
  await setJsonSetting(STORE_KEY, values.slice(0, MAX_PIPELINES), ownerKey);
}

export async function getContentPipelines(ownerKey) {
  const pipelines = await readStore(ownerKey);
  return pipelines.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export async function getContentPipeline(ownerKey, id) {
  const pipelines = await readStore(ownerKey);
  return pipelines.find(item => item.id === id) || null;
}

export async function createContentPipeline(ownerKey, createdBy, input = {}) {
  const pipelines = await readStore(ownerKey);
  const pipeline = makePipeline(ownerKey, createdBy, input);
  pipelines.unshift(pipeline);
  await writeStore(ownerKey, pipelines);
  return pipeline;
}

export async function updateContentPipeline(ownerKey, id, patch = {}, expectedVersion = null) {
  const pipelines = await readStore(ownerKey);
  const index = pipelines.findIndex(item => item.id === id);
  if (index < 0) return null;
  const current = pipelines[index];
  if (expectedVersion !== null && Number(expectedVersion) !== current.version) {
    const error = new Error('Pipeline đã được cập nhật ở phiên khác. Hãy tải lại trước khi ghi đè.');
    error.status = 409;
    error.code = 'PIPELINE_VERSION_CONFLICT';
    throw error;
  }
  const merged = normalizePipeline({ ...current, ...patch, id: current.id, workspaceId: ownerKey, createdAt: current.createdAt, version: current.version + 1, updatedAt: new Date().toISOString() }, ownerKey);
  pipelines[index] = merged;
  await writeStore(ownerKey, pipelines);
  return merged;
}

export async function deleteContentPipeline(ownerKey, id) {
  const pipelines = await readStore(ownerKey);
  const next = pipelines.filter(item => item.id !== id);
  if (next.length === pipelines.length) return false;
  await writeStore(ownerKey, next);
  return true;
}

export async function duplicateContentPipeline(ownerKey, id, createdBy) {
  const current = await getContentPipeline(ownerKey, id);
  if (!current) return null;
  const copy = makePipeline(ownerKey, createdBy, { name: `${current.name} — bản sao`, sourceContent: current.sourceContent });
  Object.assign(copy, {
    generatedContent: current.generatedContent,
    variants: current.variants,
    selectedVariant: current.selectedVariant,
    objective: current.objective,
    tone: current.tone,
    language: current.language,
    contentLength: current.contentLength,
    postFormat: current.postFormat,
    linkUrl: current.linkUrl,
    cta: current.cta,
    hashtags: current.hashtags,
    media: current.media,
  });
  const pipelines = await readStore(ownerKey);
  pipelines.unshift(copy);
  await writeStore(ownerKey, pipelines);
  return copy;
}

export function pipelineContent(pipeline) {
  return text(pipeline?.generatedContent, 20_000) || text(pipeline?.sourceContent, 12_000);
}
