import { NextResponse } from 'next/server';
import { generateAIContent, generateAIVariants } from '@/lib/ai';
import { getJsonSetting, addAuditLog } from '@/lib/db-runtime';
import { getContentPipeline, updateContentPipeline } from '@/lib/content-pipelines';
import { checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

const TONES = { professional: 'chuyên nghiệp, rõ ràng', friendly: 'thân thiện, gần gũi', youthful: 'trẻ trung, năng động', persuasive: 'thuyết phục nhưng không cường điệu', inspiring: 'truyền cảm hứng', brand: 'theo Brand Voice' };
const LENGTHS = { short: 'ngắn, khoảng 70-110 từ', medium: 'vừa, khoảng 140-220 từ', long: 'chi tiết, khoảng 250-350 từ' };

export async function POST(request, { params }) {
  try {
    const access = await checkWorkspaceRole(request, ['owner', 'editor']);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
    const ownerKey = access.email || 'local-owner';
    const rate = checkRateLimit(`pipeline-generate:${ownerKey}`, { limit: 6, windowMs: 60_000 });
    if (!rate.allowed) return NextResponse.json({ error: 'Bạn đã dùng hết lượt tạo AI trong phút này. Hãy thử lại sau.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const pipeline = await getContentPipeline(ownerKey, id);
    if (!pipeline) return NextResponse.json({ error: 'Không tìm thấy pipeline.' }, { status: 404 });
    if (!pipeline.sourceContent.trim()) return NextResponse.json({ error: 'Hãy nhập chủ đề hoặc nội dung gốc trước khi tạo bằng AI.' }, { status: 400 });
    const brand = await getJsonSetting('brand_profile', {}, ownerKey);
    const brandNote = pipeline.tone === 'brand' ? [brand.voice, brand.audience && `Đối tượng: ${brand.audience}`, brand.cta && `CTA ưu tiên: ${brand.cta}`, brand.forbiddenWords && `Tránh: ${brand.forbiddenWords}`].filter(Boolean).join('. ') : '';
    const tone = [TONES[pipeline.tone] || TONES.friendly, LENGTHS[pipeline.contentLength] || LENGTHS.medium, brandNote, 'Không bịa số liệu hoặc cam kết tuyệt đối. Có hook, nội dung chính, CTA và 3-5 hashtag.'].filter(Boolean).join('. ');
    const primary = await generateAIContent({ topic: pipeline.sourceContent.slice(0, 10_000), tone, platform: 'Facebook', language: pipeline.language === 'en' ? 'English' : 'tiếng Việt', ownerKey });
    const alternatives = await generateAIVariants({ content: primary.content, count: 3, ownerKey });
    const variants = [primary.content, ...alternatives.map(item => String(item))].filter(Boolean).slice(0, 3);
    const updated = await updateContentPipeline(ownerKey, id, { generatedContent: variants[0] || primary.content, variants, selectedVariant: 0, status: 'writing', currentStep: Math.max(1, pipeline.currentStep) }, body.expectedVersion ?? pipeline.version);
    await addAuditLog({ action: 'generated', entity: 'facebook_pipeline', entityId: id, actorEmail: access.email, ownerKey, details: { model: primary.model, variants: variants.length } });
    return NextResponse.json({ pipeline: updated, model: primary.model });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo nội dung AI.') }, { status: error.status || 500 });
  }
}
