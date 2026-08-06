import { NextResponse } from 'next/server';
import { generateAIVideoBrief } from '@/lib/ai';
import { checkWorkspaceRole } from '@/lib/identity';
import { checkRateLimit, safeErrorMessage } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

const WORKFLOWS = {
  text_to_video: { label: 'Văn bản → video', instruction: 'Chuyển ý tưởng văn bản thành video ngắn có hook, voiceover, cảnh minh họa và caption.' },
  article_to_video: { label: 'Bài viết → video tóm tắt', instruction: 'Tóm tắt bài viết thành video dễ hiểu, giữ các ý chính, không bịa thêm thông tin.' },
  script_to_scenes: { label: 'Kịch bản → phân cảnh', instruction: 'Chuyển kịch bản thành storyboard có thứ tự cảnh, thời lượng, visual, voiceover và text trên màn hình.' },
  slides_to_video: { label: 'Slide → video thuyết trình', instruction: 'Chuyển nội dung từng slide thành lời thuyết minh, cảnh chuyển slide, key message và nhịp trình bày.' },
  image_to_motion: { label: 'Hình ảnh → video chuyển động', instruction: 'Tạo storyboard motion từ mô tả ảnh; đề xuất camera movement, ánh sáng, depth và prompt visual cho từng cảnh.' },
  long_to_short: { label: 'Video dài → video ngắn', instruction: 'Phân tích transcript video dài, chọn các đoạn có hook và giá trị để tạo Shorts. Timestamps phải được ưu tiên.' },
  horizontal_to_vertical: { label: 'Video ngang → video dọc', instruction: 'Lập kế hoạch chuyển video ngang sang 9:16, đề xuất crop, subject tracking, safe zones và caption placement.' },
  podcast_to_video: { label: 'Podcast → video có phụ đề', instruction: 'Tạo storyboard podcast dạng short video, có subtitle style, speaker focus, B-roll và nhạc nền nhẹ.' },
  product_ad: { label: 'Ảnh sản phẩm → video quảng cáo', instruction: 'Tạo video quảng cáo sản phẩm có problem, benefit, proof an toàn, CTA, cảnh product beauty shot và B-roll.' },
};

export async function POST(request) {
  const access = await checkWorkspaceRole(request, ['owner', 'editor', 'reviewer']);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const ownerKey = access.email || process.env.WORKSPACE_OWNER_EMAIL?.trim().toLowerCase() || 'local-owner';
  const rate = checkRateLimit(`content-to-video:${ownerKey}`, { limit: 8, windowMs: 60_000 });
  if (!rate.allowed) return NextResponse.json({ error: 'AI đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.' }, { status: 429 });
  try {
    const body = await request.json().catch(() => ({}));
    const workflow = WORKFLOWS[body.workflow] ? body.workflow : 'text_to_video';
    const input = String(body.input || '').trim();
    if (input.length < 10) return NextResponse.json({ error: 'Hãy nhập nội dung hoặc mô tả đầu vào dài hơn 10 ký tự.' }, { status: 400 });
    const aspectRatio = ['9:16', '16:9', '1:1'].includes(body.aspectRatio) ? body.aspectRatio : (workflow === 'horizontal_to_vertical' ? '9:16' : '9:16');
    const duration = Math.min(180, Math.max(15, Number(body.duration) || (workflow === 'long_to_short' ? 45 : 60)));
    const brief = await generateAIVideoBrief({
      topic: `Workflow: ${WORKFLOWS[workflow].label}. ${WORKFLOWS[workflow].instruction}\n\nĐầu vào của người dùng:\n${input}\n\nYêu cầu bổ sung:\n${String(body.instructions || '').slice(0, 2_000)}`,
      duration,
      aspectRatio,
      language: String(body.language || 'tiếng Việt').slice(0, 80),
      ownerKey,
    });
    return NextResponse.json({ workflow, workflowLabel: WORKFLOWS[workflow].label, brief, nextStep: workflow === 'long_to_short' ? 'Mở Auto Edit AI và dán transcript có timestamp để cắt Shorts.' : workflow === 'horizontal_to_vertical' ? 'Mở Video Studio để chọn video, căn khung 9:16 và preview.' : 'Review storyboard, lưu project rồi mở Video Studio để chỉnh và xuất preview.' });
  } catch (error) {
    console.error('POST /api/ai/content-to-video failed:', error);
    return NextResponse.json({ error: safeErrorMessage(error, 'Không thể tạo video từ nội dung.') }, { status: 500 });
  }
}
