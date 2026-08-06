import BrandBrainForm from '@/components/BrandBrainForm';

export default function BrandPage() {
  return <div className="max-w-5xl animate-fadeIn"><BrandBrainForm /><div className="card mt-4"><p className="eyebrow">Cách dùng</p><div className="grid md:grid-cols-3 gap-3 mt-3"><div className="soft-panel"><strong className="text-sm text-white">1. Mô tả</strong><p className="text-xs text-dark-500 mt-2">Nói rõ khách hàng và giá trị bạn mang lại.</p></div><div className="soft-panel"><strong className="text-sm text-white">2. Chuẩn hóa</strong><p className="text-xs text-dark-500 mt-2">Chọn giọng văn và những từ cần tránh.</p></div><div className="soft-panel"><strong className="text-sm text-white">3. Tái sử dụng</strong><p className="text-xs text-dark-500 mt-2">AI và Autopilot dùng lại bối cảnh này cho mọi bản nháp.</p></div></div></div></div>;
}
