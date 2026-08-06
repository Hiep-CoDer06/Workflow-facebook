import Link from 'next/link';
import {
  ArrowRight,
  Captions,
  Check,
  Clapperboard,
  Download,
  FileVideo,
  Music2,
  Scissors,
  Sparkles,
  Upload,
} from 'lucide-react';

const workflow = [
  { number: '01', title: 'Tải video lên', text: 'Chọn video từ máy hoặc Google Drive, rồi đặt tỷ lệ phù hợp cho kênh của bạn.', icon: Upload },
  { number: '02', title: 'Chọn tác vụ AI', text: 'Tạo clip ngắn, tìm highlight, chuẩn bị phụ đề hoặc tinh chỉnh bản dựng.', icon: Sparkles },
  { number: '03', title: 'Xem lại và chỉnh sửa', text: 'Kiểm tra khung hình, chữ, màu sắc và đoạn cắt trước khi xuất.', icon: Scissors },
  { number: '04', title: 'Xuất và đăng', text: 'Tải video preview hoặc đưa sang Publish Center để lên lịch Facebook.', icon: Download },
];

const features = [
  { title: 'Auto Edit có kiểm soát', text: 'AI đề xuất highlight từ transcript. Bạn xem lý do và chọn đoạn trước khi áp dụng.', icon: Scissors },
  { title: 'Phụ đề và brand layer', text: 'Đặt caption, màu chữ, vị trí và watermark trong cùng một preview.', icon: Captions },
  { title: 'Từ video dài đến Shorts', text: 'Tạo nhiều phương án clip ngắn để review, rồi dùng lại cho Reels và Shorts.', icon: FileVideo },
  { title: 'Âm thanh rõ ràng', text: 'Thiết lập nhịp dựng, âm lượng và gợi ý xử lý âm thanh trong kế hoạch AI.', icon: Music2 },
];

const faqs = [
  ['WangHie có tự đăng video không?', 'Có. Sau khi video đã được duyệt và xuất, bạn có thể chuyển sang Publish Center để lên lịch hoặc đăng lên Facebook Page đã kết nối.'],
  ['AI có tự thay đổi video gốc không?', 'Không. Studio làm việc với bản preview trong trình duyệt. Bạn luôn xem lại và lưu/xuất phiên bản mình chọn.'],
  ['Tôi có thể bắt đầu nếu chưa kết nối Facebook không?', 'Có. Bạn vẫn có thể tải video, tạo kế hoạch Auto Edit và xuất preview. Kết nối Facebook chỉ cần thiết khi xuất bản.'],
];

export default function LandingPage() {
  return <div className="landing-shell">
    <header className="landing-nav">
      <Link href="/" className="landing-logo" aria-label="WangHie trang chủ"><span className="landing-logo-mark">W</span><span>WangHie</span></Link>
      <nav className="hidden md:flex items-center gap-7 text-sm text-slate-600" aria-label="Điều hướng sản phẩm"><a href="#product">Sản phẩm</a><a href="#solutions">Giải pháp</a><Link href="/pricing">Bảng giá</Link><a href="#faq">Tài nguyên</a></nav>
      <div className="flex items-center gap-2"><Link href="/login" className="landing-login">Đăng nhập</Link><Link href="/register" className="landing-nav-cta">Đăng ký</Link></div>
    </header>

    <main>
      <section className="landing-hero" id="product">
        <div className="landing-hero-copy">
          <div className="landing-kicker"><span className="landing-kicker-dot" /> AI video editor</div>
          <h1>Biến video thô thành <em>nội dung sẵn sàng đăng.</em></h1>
          <p className="landing-hero-lead">WangHie giúp bạn cắt video, tìm highlight, chuẩn bị phụ đề, tạo Shorts và xuất bản Facebook trong một workflow rõ ràng.</p>
          <div className="flex flex-wrap items-center gap-3 mt-8"><Link href="/video-studio" className="landing-primary-cta">Tạo video đầu tiên <ArrowRight size={17} /></Link><a href="#workflow" className="landing-secondary-cta"><Clapperboard size={15} /> Xem quy trình</a></div>
          <div className="landing-proof-row"><span><Check size={15} /> Xem lại trước khi xuất</span><span><Check size={15} /> Giữ video gốc trên máy</span><span><Check size={15} /> Tối ưu cho Facebook</span></div>
        </div>

        <div className="landing-hero-visual" aria-label="Mô phỏng trình chỉnh sửa video WangHie">
          <div className="hero-orbit hero-orbit-one" /><div className="hero-orbit hero-orbit-two" />
          <div className="landing-product-window">
            <div className="product-window-top"><span className="window-dots"><i /><i /><i /></span><span className="window-title">WangHie / Video Studio</span><span className="window-status">SAVED</span></div>
            <div className="product-window-body">
              <div className="product-window-sidebar"><div className="window-brand">W</div><span className="window-nav-active" /><span /><span /><span /></div>
              <div className="product-window-main">
                <div className="product-window-heading"><div><small>SHORT CLIP</small><strong>3 mẹo chăm cây</strong></div><span className="window-badge">9:16</span></div>
                <div className="product-image-placeholder"><Clapperboard size={18} /><span>Video preview</span></div>
                <div className="product-progress"><span /></div>
                <div className="product-step-list"><div className="product-step-done"><span>✓</span><div><strong>Transcript</strong><small>Đã nhận diện 04:12</small></div></div><div className="product-step-current"><span>2</span><div><strong>Highlights</strong><small>3 đoạn được đề xuất</small></div></div><div><span>3</span><div><strong>Export</strong><small>Chờ bạn xem lại</small></div></div></div>
              </div>
              <div className="product-window-right"><small>AI PLAN</small><strong>03</strong><span>clip đề xuất</span><div className="queue-line-mini"><i /><i /><i /></div><span className="text-[10px]">Review trước khi xuất</span></div>
            </div>
          </div>
        </div>
      </section>

      <section id="workflow" className="landing-section landing-section-workflow"><div className="landing-section-intro"><p className="landing-eyebrow">Một luồng làm việc rõ ràng</p><h2>Từ video gốc đến bản xuất trong bốn bước.</h2><p>Không cần mở nhiều công cụ. Mỗi bước chỉ hiển thị lựa chọn cần thiết ở thời điểm đó.</p></div><div className="landing-workflow-grid">{workflow.map(item => { const Icon = item.icon; return <article className="landing-workflow-card" key={item.number}><span className="landing-step-number">{item.number}</span><div className="landing-card-icon"><Icon size={19} /></div><h3>{item.title}</h3><p>{item.text}</p></article>; })}</div></section>

      <section id="solutions" className="landing-section landing-feature-section"><div className="landing-feature-copy"><p className="landing-eyebrow">Công cụ vừa đủ</p><h2>Dành cho video cần đi từ ý tưởng đến xuất bản.</h2><p>WangHie kết hợp AI planning với một studio nhẹ, cho phép bạn giữ quyền quyết định ở những điểm quan trọng.</p><Link href="/video-studio" className="landing-text-link">Mở Video Studio <ArrowRight size={16} /></Link></div><div className="landing-feature-grid">{features.map(item => { const Icon = item.icon; return <article className="landing-feature-card" key={item.title}><Icon size={20} /><h3>{item.title}</h3><p>{item.text}</p></article>; })}</div></section>

      <section className="landing-section landing-usecase-section"><div className="landing-section-intro"><p className="landing-eyebrow">Dùng cho nội dung thực tế</p><h2>Một project, nhiều cách xuất bản.</h2></div><div className="landing-usecase-grid"><article><span>01</span><h3>Creator</h3><p>Rút video dài thành Shorts, giữ phần mở đầu đủ mạnh và caption dễ xem trên điện thoại.</p></article><article><span>02</span><h3>Marketing team</h3><p>Chuẩn hóa hook, logo và tỷ lệ để mọi video chiến dịch đi theo cùng một brand kit.</p></article><article><span>03</span><h3>Chủ shop</h3><p>Tạo video sản phẩm nhanh, sau đó lên lịch đăng Facebook mà không phải chuyển công cụ.</p></article></div></section>

      <section id="faq" className="landing-section max-w-5xl mx-auto px-6"><div className="landing-section-intro"><p className="landing-eyebrow">Câu hỏi thường gặp</p><h2>Thông tin cần biết trước khi bắt đầu.</h2></div><div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">{faqs.map(([question, answer]) => <details className="group py-5" key={question}><summary className="cursor-pointer list-none pr-8 text-sm font-bold text-slate-900 marker:content-['']">{question}<span className="float-right text-teal-700 group-open:rotate-45 transition-transform">+</span></summary><p className="max-w-3xl pt-3 text-sm leading-6 text-slate-600">{answer}</p></details>)}</div></section>

      <section className="landing-final-cta"><div><p className="landing-eyebrow">Bắt đầu một project</p><h2>Đưa video đầu tiên vào Studio.</h2><p>Chọn video, chọn mục tiêu và xem WangHie đề xuất bước tiếp theo.</p></div><Link href="/video-studio" className="landing-primary-cta">Tạo video đầu tiên <ArrowRight size={17} /></Link></section>
    </main>
    <footer className="landing-footer" role="contentinfo"><Link href="/" className="landing-logo"><span className="landing-logo-mark">W</span><span>WangHie</span></Link><span>AI Video Editor · Create, review, publish.</span><Link href="/login">Đăng nhập workspace</Link></footer>
  </div>;
}
