'use client';

import { useEffect, useState } from 'react';
import { Brain, Check, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

const FIELDS = [
  ['name', 'Tên thương hiệu', 'Ví dụ: WangHie Studio'],
  ['audience', 'Khách hàng mục tiêu', 'Họ là ai, đang gặp vấn đề gì?'],
  ['promise', 'Lời hứa thương hiệu', 'Bạn giúp khách hàng đạt được điều gì?'],
  ['preferredWords', 'Từ ngữ nên dùng', 'Ví dụ: rõ ràng, thực tế, chủ động'],
  ['forbiddenWords', 'Từ ngữ cần tránh', 'Ví dụ: cam kết quá mức, giật tít'],
  ['cta', 'CTA mặc định', 'Ví dụ: Nhắn tin để được tư vấn'],
];

export default function BrandBrainForm() {
  const { toast } = useToast();
  const [profile, setProfile] = useState({ voice: 'Chuyên nghiệp, rõ ràng và gần gũi' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => { fetch('/api/brand').then(response => response.json()).then(data => setProfile(data.profile || profile)).catch(() => {}).finally(() => setLoading(false)); }, []);
  const update = (key, value) => setProfile(current => ({ ...current, [key]: value }));
  const save = async () => {
    setSaving(true);
    try {
      const response = await fetch('/api/brand', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể lưu Brand Brain');
      setProfile(data.profile);
      toast('Đã lưu bộ não thương hiệu.', 'success');
    } catch (error) { toast(error.message, 'error'); } finally { setSaving(false); }
  };
  if (loading) return <div className="card skeleton-card h-64" />;
  return <div className="space-y-4"><div className="card border-violet-800/30"><div className="flex items-start justify-between gap-3"><div><p className="eyebrow text-violet-300">Brand Brain</p><h1 className="page-title mt-1">Giữ giọng thương hiệu nhất quán</h1><p className="page-subtitle mt-2">AI sẽ dùng bộ thông tin này làm bối cảnh khi tạo nội dung và kế hoạch Autopilot.</p></div><Brain className="text-violet-300" size={25} /></div><div className="grid md:grid-cols-2 gap-4 mt-6">{FIELDS.map(([key, label, placeholder]) => <label className="block" key={key}><span className="field-label">{label}</span><input className="input-field w-full" value={profile[key] || ''} placeholder={placeholder} onChange={event => update(key, event.target.value)} /></label>)}<label className="block md:col-span-2"><span className="field-label">Giọng văn tổng thể</span><textarea className="textarea-field w-full" rows={3} value={profile.voice || ''} placeholder="Ví dụ: ấm áp, có ví dụ thực tế, không phô trương" onChange={event => update('voice', event.target.value)} /></label></div><div className="flex items-center justify-between gap-3 mt-5"><p className="text-xs text-dark-500">Thông tin được lưu trong workspace của bạn.</p><button className="btn-primary" onClick={save} disabled={saving}>{saving ? <><Loader2 size={15} className="animate-spin" /> Đang lưu...</> : <><Check size={15} /> Lưu Brand Brain</>}</button></div></div></div>;
}
