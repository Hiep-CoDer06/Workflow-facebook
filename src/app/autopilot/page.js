import AutopilotPanel from '@/components/AutopilotPanel';

export default function AutopilotPage() {
  return <div className="max-w-6xl animate-fadeIn"><AutopilotPanel /><div className="card mt-4"><p className="eyebrow">Nguyên tắc an toàn</p><div className="grid md:grid-cols-3 gap-3 mt-3"><div className="soft-panel"><strong className="text-sm text-white">AI đề xuất</strong><p className="text-xs text-dark-500 mt-2">Không tự ý đăng bài mới nếu bạn chưa duyệt.</p></div><div className="soft-panel"><strong className="text-sm text-white">Bạn quyết định</strong><p className="text-xs text-dark-500 mt-2">Mỗi ý tưởng có thể thêm vào bản nháp riêng.</p></div><div className="soft-panel"><strong className="text-sm text-white">Safety Center</strong><p className="text-xs text-dark-500 mt-2">Có thể dừng scheduler bất cứ lúc nào.</p></div></div></div></div>;
}
