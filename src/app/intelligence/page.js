'use client';

import { useState } from 'react';
import { Gauge, Lightbulb, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function IntelligencePage() {
  const { toast } = useToast();
  const [content, setContent] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const score = async () => { setLoading(true); try { const response = await fetch('/api/content/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }) }); const data = await response.json(); if (!response.ok || data.error) throw new Error(data.error || 'Không thể chấm điểm'); setResult(data); } catch (error) { toast(error.message, 'error'); } finally { setLoading(false); } };
  return <div className="max-w-6xl animate-fadeIn"><div className="mb-6"><p className="eyebrow">Content Intelligence</p><h1 className="page-title">Biết bài viết đã sẵn sàng chưa</h1><p className="page-subtitle">Chấm điểm hook, cấu trúc, CTA, tương tác và hashtag trước khi đưa nội dung vào pipeline.</p></div><div className="grid lg:grid-cols-[1fr_360px] gap-5"><section className="card"><label className="field-label">Nội dung Facebook</label><textarea className="textarea-field" rows={16} value={content} onChange={event => setContent(event.target.value)} placeholder="Dán caption vào đây để phân tích..." /><div className="flex justify-end mt-4"><button className="btn-primary" onClick={score} disabled={loading || !content.trim()}>{loading ? <><Loader2 size={15} className="animate-spin" /> Đang phân tích...</> : <><Gauge size={15} /> Chấm điểm</>}</button></div></section><section className="card">{!result ? <div className="empty-state"><Lightbulb size={30} className="text-dark-700 mb-3" /><p className="empty-state-title">Chưa có kết quả</p><p className="text-xs text-dark-500 mt-2">Kết quả chỉ là gợi ý biên tập, không thay thế dữ liệu Facebook thật.</p></div> : <><div className="flex items-end justify-between gap-3"><div><p className="eyebrow">Quality score</p><p className="text-5xl font-bold text-white mt-2">{result.score}<span className="text-lg text-dark-500">/100</span></p></div><span className="badge bg-primary-900/30 text-primary-300">{result.wordCount} từ</span></div><div className="space-y-3 mt-6">{result.checks.map(item => <div className="soft-panel" key={item.id}><div className="flex items-center justify-between gap-2"><strong className="text-xs text-dark-100">{item.label}</strong><span className={item.ok ? 'text-emerald-300 text-xs' : 'text-amber-300 text-xs'}>{item.ok ? 'Đạt' : 'Nên cải thiện'}</span></div><p className="text-[11px] text-dark-500 mt-1">{item.detail}</p></div>)}</div></>}</section></div></div>;
}
