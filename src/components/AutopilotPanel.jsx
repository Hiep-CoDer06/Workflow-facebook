'use client';

import { useState } from 'react';
import { CalendarDays, Check, Loader2, Plus, Sparkles } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function AutopilotPanel() {
  const { toast } = useToast();
  const [objective, setObjective] = useState('Tăng tương tác cho Fanpage trong tháng này');
  const [tone, setTone] = useState('Chuyên nghiệp, gần gũi');
  const [days, setDays] = useState(7);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(null);

  const generatePlan = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/autopilot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ objective, tone, days }) });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể tạo kế hoạch');
      setPlan(data);
      toast('Đã tạo kế hoạch nội dung.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const saveDraft = async (idea) => {
    setSaving(idea.id);
    try {
      const response = await fetch('/api/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: idea.title, content: idea.content || idea.brief, status: 'draft', approval_status: 'draft', ai_generated: Boolean(idea.ai) }) });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể lưu bản nháp');
      setPlan(current => ({ ...current, ideas: current.ideas.map(item => item.id === idea.id ? { ...item, saved: true } : item) }));
      toast('Đã thêm vào bản nháp.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setSaving(null);
    }
  };

  return <section className="card border-primary-800/30">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="eyebrow text-primary-300">WangHie Autopilot</p><h2 className="text-xl font-bold text-white mt-1">Tạo kế hoạch nội dung có kiểm soát</h2><p className="text-sm text-dark-400 mt-2 max-w-2xl">Nhập mục tiêu, WangHie chia thành các trụ cột nội dung. Bạn vẫn duyệt từng bản nháp trước khi đưa vào lịch đăng.</p></div>
      <Sparkles className="text-primary-300" size={22} />
    </div>
    <div className="grid md:grid-cols-[minmax(0,1fr)_180px_120px_auto] gap-3 mt-5">
      <input className="input-field" value={objective} onChange={event => setObjective(event.target.value)} aria-label="Mục tiêu Autopilot" />
      <select className="select-field" value={tone} onChange={event => setTone(event.target.value)} aria-label="Giọng thương hiệu"><option>Chuyên nghiệp, gần gũi</option><option>Trẻ trung, năng động</option><option>Sang trọng, tinh tế</option></select>
      <select className="select-field" value={days} onChange={event => setDays(Number(event.target.value))} aria-label="Số ngày"><option value={7}>7 ngày</option><option value={14}>14 ngày</option><option value={30}>30 ngày</option></select>
      <button className="btn-primary" onClick={generatePlan} disabled={loading || !objective.trim()}>{loading ? <><Loader2 size={15} className="animate-spin" /> Đang tạo...</> : <><CalendarDays size={15} /> Tạo kế hoạch</>}</button>
    </div>
    {plan && <div className="mt-5 pt-5 border-t border-dark-800"><div className="soft-panel mb-3"><p className="text-xs text-dark-300"><strong className="text-primary-300">Chiến lược:</strong> {plan.strategy}</p></div><div className="grid md:grid-cols-2 gap-3">{plan.ideas.map(idea => <div className="soft-panel" key={idea.id}><div className="flex items-start justify-between gap-2"><div><span className="badge bg-primary-900/30 text-primary-300">{idea.pillar}</span><h3 className="text-sm font-semibold text-dark-100 mt-2">{idea.title}</h3></div>{idea.ai && <span className="badge bg-violet-900/30 text-violet-300">AI</span>}</div><p className="text-xs text-dark-400 mt-2 line-clamp-3 whitespace-pre-wrap">{idea.content || idea.brief}</p><button className="btn-secondary text-xs mt-3" onClick={() => saveDraft(idea)} disabled={idea.saved || saving === idea.id}>{idea.saved ? <><Check size={14} /> Đã thêm</> : saving === idea.id ? 'Đang lưu...' : <><Plus size={14} /> Thêm bản nháp</>}</button></div>)}</div></div>}
  </section>;
}
