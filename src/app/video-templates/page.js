'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Film, Palette, Play, Upload } from 'lucide-react';
import { VIDEO_TEMPLATES } from '@/lib/videoTemplates';

export default function VideoTemplatesPage() {
  const [selectedId, setSelectedId] = useState(VIDEO_TEMPLATES[0].id);
  const [brandName, setBrandName] = useState('WangHie');
  const [brandColor, setBrandColor] = useState('#f6c453');
  const [logoUrl, setLogoUrl] = useState('');
  const [message, setMessage] = useState('');
  const selected = VIDEO_TEMPLATES.find(template => template.id === selectedId) || VIDEO_TEMPLATES[0];

  const useTemplate = () => {
    const config = { ...selected, brandName: brandName.trim().slice(0, 80), brandColor, logoUrl: logoUrl.trim().slice(0, 500) };
    localStorage.setItem('wanghie_video_template', JSON.stringify(config));
    setMessage(`Đã chọn template “${selected.name}”. Mở Video Studio để áp dụng vào preview.`);
  };

  return (
    <div className="max-w-7xl animate-fadeIn space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4"><div><p className="eyebrow">Video template library</p><h1 className="page-title mt-2">Thư viện template video</h1><p className="page-subtitle mt-2 max-w-2xl">Chọn một preset, thay brand kit rồi bắt đầu tạo video mà không cần cấu hình lại từ đầu.</p></div><Link href="/video-studio" className="btn-secondary"><Film size={15} /> Mở Video Studio</Link></header>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px] items-start"><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{VIDEO_TEMPLATES.map(template => <button type="button" key={template.id} onClick={() => setSelectedId(template.id)} className={`card text-left min-h-[154px] transition ${selectedId === template.id ? 'border-primary-500 bg-primary-500/10' : 'hover:border-dark-600'}`} aria-pressed={selectedId === template.id}><div className="flex items-center justify-between gap-2"><span className="badge">{template.category}</span>{selectedId === template.id && <Check size={16} className="text-primary-300" />}</div><h2 className="text-base font-semibold text-white mt-4">{template.name}</h2><p className="text-xs text-dark-400 mt-2">{template.ratio} · {template.duration}s · {template.visualStyle}</p><p className="text-[11px] text-dark-500 mt-3">Caption {template.captionPosition} · {template.musicMood}</p></button>)}</section><aside className="card sticky top-5"><div className="flex items-center gap-3"><div className="brand-mark"><Palette size={17} /></div><div><p className="eyebrow">Brand kit</p><h2 className="text-lg font-semibold text-white mt-1">{selected.name}</h2></div></div><div className="space-y-4 mt-5"><label className="block"><span className="field-label">Tên thương hiệu</span><input className="input-field w-full mt-2" value={brandName} onChange={event => setBrandName(event.target.value)} /></label><label className="block"><span className="field-label">Màu thương hiệu</span><input className="h-10 w-full mt-2 rounded-lg bg-dark-900 border border-dark-700 p-1 cursor-pointer" type="color" value={brandColor} onChange={event => setBrandColor(event.target.value)} /></label><label className="block"><span className="field-label">Logo URL hoặc Drive fileId</span><input className="input-field w-full mt-2" value={logoUrl} onChange={event => setLogoUrl(event.target.value)} placeholder="Tuỳ chọn" /></label></div><div className="soft-panel mt-5 text-xs text-dark-300"><p>Tỉ lệ: <strong className="text-white">{selected.ratio}</strong></p><p className="mt-2">Thời lượng: <strong className="text-white">{selected.duration} giây</strong></p><p className="mt-2">Watermark: <strong className="text-white">{selected.watermark ? 'Bật' : 'Tắt'}</strong></p></div><button type="button" className="btn-primary w-full mt-5" onClick={useTemplate}><Play size={15} /> Dùng template này</button>{message && <p className="text-xs text-emerald-300 mt-3" role="status">{message}</p>}</aside></div>
      <div className="soft-panel flex items-start gap-3"><Upload size={16} className="text-primary-300 mt-0.5" /><p className="text-xs text-dark-400 leading-5">Template lưu cấu hình ở trình duyệt hiện tại. Khi mở Video Studio, preset sẽ áp dụng cho tỉ lệ, caption, màu và watermark; logo thật sẽ được nối vào render worker ở bước xuất MP4.</p></div>
    </div>
  );
}
