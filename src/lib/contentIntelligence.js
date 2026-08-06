const CTA_WORDS = ['lien he', 'dang ky', 'mua ngay', 'tim hieu', 'nhan tin', 'comment', 'inbox', 'xem them'];

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function scoreContent(content = '') {
  const raw = String(content).trim();
  const text = fold(raw);
  const sentences = raw.split(/[.!?]+/).map(item => item.trim()).filter(Boolean);
  const words = raw.split(/\s+/).filter(Boolean);
  const hashtags = (raw.match(/#[\p{L}\d_]+/gu) || []).length;
  const hasQuestion = raw.includes('?');
  const hasCta = CTA_WORDS.some(term => text.includes(term));
  const hook = words.length >= 5 && words.length <= 30;
  const readability = words.length ? Math.max(20, Math.min(100, Math.round(100 - Math.max(0, words.length / Math.max(1, sentences.length) - 24) * 3))) : 0;
  const checks = [
    { id: 'hook', label: 'Hook dễ đọc', ok: hook, detail: hook ? 'Phần mở đầu đủ ngắn để tạo điểm dừng.' : 'Nên mở đầu bằng một câu ngắn, rõ lợi ích hoặc vấn đề.' },
    { id: 'structure', label: 'Cấu trúc dễ quét', ok: sentences.length >= 2 && words.length >= 35, detail: sentences.length >= 2 && words.length >= 35 ? 'Có nhiều nhịp nội dung để đọc trên Feed.' : 'Nên thêm ngữ cảnh và tách nội dung thành các đoạn ngắn.' },
    { id: 'cta', label: 'CTA rõ ràng', ok: hasCta, detail: hasCta ? 'Đã có hành động tiếp theo.' : 'Thêm CTA tự nhiên như “Tìm hiểu thêm” hoặc “Nhắn tin”.' },
    { id: 'conversation', label: 'Có yếu tố tương tác', ok: hasQuestion, detail: hasQuestion ? 'Có câu hỏi kích hoạt bình luận.' : 'Cân nhắc thêm câu hỏi nếu mục tiêu là tương tác.' },
    { id: 'hashtags', label: 'Hashtag vừa đủ', ok: hashtags <= 5, detail: hashtags <= 5 ? `${hashtags} hashtag trong ngưỡng an toàn.` : 'Nên giữ tối đa 5 hashtag liên quan.' },
  ];
  const blockers = checks.filter(item => !item.ok && ['hook', 'structure'].includes(item.id));
  return { score: Math.round(checks.filter(item => item.ok).length / checks.length * 100), wordCount: words.length, sentenceCount: sentences.length, hashtags, readability, checks, blockers, recommendations: checks.filter(item => !item.ok).map(item => item.detail) };
}
