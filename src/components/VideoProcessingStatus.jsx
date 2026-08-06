import { Loader2 } from 'lucide-react';

const MODES = {
  brief: { title: 'Đang tạo video brief', current: 1, detail: 'AI đang xây hook, kịch bản và storyboard để bạn duyệt.' },
  autoEdit: { title: 'Đang phân tích video', current: 2, detail: 'AI đang đọc transcript, đánh giá highlight và đề xuất các đoạn ngắn.' },
  export: { title: 'Đang xuất preview', current: 3, detail: 'Trình duyệt đang render video. Giữ tab này mở đến khi hoàn tất.' },
};

const STEPS = ['Chuẩn bị', 'Phân tích', 'Xuất preview'];

export default function VideoProcessingStatus({ briefLoading, autoEditLoading, exporting }) {
  const mode = briefLoading ? MODES.brief : autoEditLoading ? MODES.autoEdit : exporting ? MODES.export : null;
  if (!mode) return null;
  return <section className="video-processing-status" aria-live="polite" aria-label="Trạng thái xử lý video"><Loader2 size={18} className="animate-spin" /><div><strong>{mode.title}</strong><p>{mode.detail}</p></div><ol>{STEPS.map((step, index) => <li className={index + 1 <= mode.current ? 'is-active' : ''} key={step}><span>{index + 1}</span>{step}</li>)}</ol></section>;
}
