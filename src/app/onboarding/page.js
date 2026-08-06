'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, CheckCircle2, Facebook, HardDrive, RefreshCw, Settings2, Sparkles, Table2 } from 'lucide-react';

const INITIAL_STATUS = { facebook: null, google: null, health: null };

export default function OnboardingPage() {
  const [status, setStatus] = useState(INITIAL_STATUS);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    const [facebookResponse, driveResponse, sheetsResponse, healthResponse] = await Promise.all([
      fetch('/api/facebook').catch(() => null),
      fetch('/api/drive').catch(() => null),
      fetch('/api/sheets').catch(() => null),
      fetch('/api/health').catch(() => null),
    ]);
    const facebook = facebookResponse?.ok ? await facebookResponse.json() : { configured: false };
    const drive = driveResponse?.ok ? await driveResponse.json() : null;
    const sheets = sheetsResponse?.ok ? await sheetsResponse.json() : null;
    const health = healthResponse?.ok ? await healthResponse.json() : null;
    setStatus({ facebook, google: { drive: Array.isArray(drive) || Boolean(drive?.connected), sheets: Array.isArray(sheets) || Boolean(sheets?.connected) }, health });
    setLoading(false);
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const facebookReady = Boolean(status.facebook?.configured);
  const googleReady = Boolean(status.google?.drive || status.google?.sheets);
  const steps = [
    { number: '01', title: 'Kết nối Facebook', text: 'Cho phép WangHie làm việc với Fanpage bạn chọn.', ready: facebookReady, icon: Facebook, action: facebookReady ? '/app' : '/api/facebook/oauth/start', actionLabel: facebookReady ? 'Mở workspace' : 'Kết nối Facebook', external: !facebookReady },
    { number: '02', title: 'Chọn công cụ media', text: 'Kết nối Google Drive hoặc bắt đầu với bài text-only.', ready: googleReady, icon: HardDrive, action: '/settings', actionLabel: googleReady ? 'Xem cài đặt' : 'Mở cài đặt', external: false },
    { number: '03', title: 'Tạo bài đầu tiên', text: 'Dùng AI, chọn lịch và đưa bài vào queue an toàn.', ready: false, icon: Sparkles, action: '/create', actionLabel: 'Bắt đầu tạo bài', external: false },
  ];

  return (
    <div className="onboarding-shell">
      <header className="onboarding-nav"><Link href="/" className="landing-logo"><span className="landing-logo-mark">W</span><span>WangHie</span></Link><div className="flex items-center gap-3"><button className="onboarding-refresh" onClick={loadStatus} disabled={loading} aria-label="Làm mới trạng thái"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button><Link href="/app" className="onboarding-skip">Bỏ qua, vào workspace <ArrowRight size={15} /></Link></div></header>
      <main className="onboarding-main"><div className="onboarding-intro"><p className="landing-kicker"><span className="landing-kicker-dot" /> Thiết lập WangHie</p><h1>Bắt đầu với một workspace Facebook sạch và rõ ràng.</h1><p>Kết nối các công cụ cần thiết, sau đó WangHie sẽ đưa bạn qua từng bước từ ý tưởng đến bài đăng đã xuất bản.</p></div><div className="onboarding-progress"><span className="onboarding-progress-fill" style={{ width: `${facebookReady ? (googleReady ? '66%' : '33%') : '0%'}` }} /></div><section className="onboarding-steps">{steps.map(step => { const Icon = step.icon; return <article className={`onboarding-step ${step.ready ? 'is-ready' : ''}`} key={step.number}><div className="onboarding-step-top"><span className="onboarding-number">{step.number}</span>{step.ready ? <CheckCircle2 size={19} className="text-emerald-500" /> : <Icon size={19} className="text-indigo-500" />}</div><h2>{step.title}</h2><p>{step.text}</p><Link href={step.action} className={step.ready ? 'onboarding-step-link onboarding-step-link-ready' : 'onboarding-step-link'}>{step.ready ? <><Check size={15} /> Đã sẵn sàng</> : <>{step.actionLabel} <ArrowRight size={15} /></>}</Link></article>; })}</section><section className="onboarding-details"><div><p className="landing-eyebrow">Bạn luôn kiểm soát</p><h2>Không có bài nào tự nhiên được đăng.</h2><p>Bài chỉ vào hàng đợi khi có lịch, được duyệt và Facebook đã kết nối. WangHie lưu lại trạng thái, retry có giới hạn và cho bạn biết phải xử lý gì tiếp theo.</p></div><div className="onboarding-detail-list"><span><CheckCircle2 size={17} /> Approval trước khi tự động đăng</span><span><Table2 size={17} /> Lưu lịch sử trong workspace</span><span><Settings2 size={17} /> Cấu hình lại bất kỳ lúc nào</span></div></section></main>
    </div>
  );
}
