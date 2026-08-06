const RISK_TERMS = ['cam ket 100%', 'chac chan khoi', 'giau nhanh', 'lua dao', 'bam ngay de nhan tien'];
const CTA_TERMS = ['lien he', 'dang ky', 'mua ngay', 'tim hieu', 'nhan tin', 'comment', 'inbox', 'xem them'];

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function evaluateContent({ content = '', existingPosts = [], scheduledAt = null, mediaType = 'none' } = {}) {
  const normalized = String(content).trim();
  const lower = fold(normalized);
  const duplicate = existingPosts.some(post => fold(String(post.content || '').trim()) === lower && lower.length > 0);
  const risks = RISK_TERMS.filter(term => lower.includes(term));
  const checks = [
    { id: 'content', label: 'Nội dung có đủ thông tin', ok: normalized.length >= 20, detail: normalized.length >= 20 ? 'Đủ độ dài để người đọc hiểu ngữ cảnh.' : 'Nên có ít nhất 20 ký tự.' },
    { id: 'cta', label: 'Có lời kêu gọi hành động', ok: CTA_TERMS.some(term => lower.includes(term)), detail: CTA_TERMS.some(term => lower.includes(term)) ? 'Đã tìm thấy CTA rõ ràng.' : 'Nên thêm một hành động tiếp theo cho người đọc.' },
    { id: 'duplicate', label: 'Không trùng bài đã lưu', ok: !duplicate, detail: duplicate ? 'Bài này giống một bài đã có trong workspace.' : 'Không phát hiện bài trùng.' },
    { id: 'risk', label: 'Không có cụm từ rủi ro', ok: risks.length === 0, detail: risks.length ? `Cần xem lại: ${risks.join(', ')}.` : 'Không phát hiện cụm từ rủi ro phổ biến.' },
    { id: 'schedule', label: 'Lịch đăng hợp lệ', ok: !scheduledAt || new Date(scheduledAt).getTime() > Date.now(), detail: !scheduledAt || new Date(scheduledAt).getTime() > Date.now() ? 'Thời gian đăng hợp lệ.' : 'Thời gian đăng phải nằm trong tương lai.' },
    { id: 'media', label: 'Định dạng media rõ ràng', ok: ['none', 'photo', 'video'].includes(mediaType), detail: ['none', 'photo', 'video'].includes(mediaType) ? 'Định dạng được hỗ trợ.' : 'Định dạng media chưa được hỗ trợ.' },
  ];
  const blockers = checks.filter(check => !check.ok && ['content', 'duplicate', 'risk', 'schedule', 'media'].includes(check.id));
  return { checks, blockers, warnings: checks.filter(check => !check.ok && check.id === 'cta'), blocked: blockers.length > 0, score: Math.max(0, Math.round((checks.filter(check => check.ok).length / checks.length) * 100)) };
}
