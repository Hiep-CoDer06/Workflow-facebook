'use client';

import { useRef, useState } from 'react';
import { Download, FileUp, Database, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function DataPage() {
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [raw, setRaw] = useState('');
  const [loading, setLoading] = useState(false);
  const download = format => { window.location.href = `/api/export?format=${format}`; };
  const readFile = event => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setRaw(String(reader.result || '')); reader.readAsText(file); };
  const importData = async () => { setLoading(true); try { const isJson = raw.trim().startsWith('{') || raw.trim().startsWith('['); const body = isJson ? JSON.parse(raw) : { csv: raw }; const response = await fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const data = await response.json(); if (!response.ok || data.error) throw new Error(data.error || 'Import thất bại'); toast(`Đã import ${data.created} bài.`, 'success'); setRaw(''); } catch (error) { toast(error.message, 'error'); } finally { setLoading(false); } };
  return <div className="max-w-5xl animate-fadeIn"><div className="mb-6"><p className="eyebrow">Data portability</p><h1 className="page-title">Import và export workspace</h1><p className="page-subtitle">Chủ động sao lưu nội dung, di chuyển dữ liệu và không bị khóa trong một công cụ.</p></div><div className="grid md:grid-cols-2 gap-4"><section className="card"><Database size={20} className="text-primary-300" /><h2 className="text-base font-semibold text-white mt-4">Export</h2><p className="text-xs text-dark-400 mt-2">Xuất toàn bộ bài viết và Brand Brain để lưu trữ hoặc phân tích.</p><div className="flex flex-wrap gap-2 mt-5"><button className="btn-primary text-xs" onClick={() => download('json')}><Download size={14} /> JSON backup</button><button className="btn-secondary text-xs" onClick={() => download('csv')}><Download size={14} /> CSV</button></div></section><section className="card"><FileUp size={20} className="text-emerald-300" /><h2 className="text-base font-semibold text-white mt-4">Import</h2><p className="text-xs text-dark-400 mt-2">Hỗ trợ JSON export của WangHie hoặc CSV có cột title, content, scheduled_at.</p><input className="hidden" ref={fileRef} type="file" accept=".json,.csv,.txt" onChange={readFile} /><button className="btn-secondary text-xs mt-5" onClick={() => fileRef.current?.click()}>Chọn file</button><textarea className="textarea-field mt-3" rows={7} value={raw} onChange={event => setRaw(event.target.value)} placeholder="Hoặc dán JSON/CSV vào đây..." /><button className="btn-primary text-xs mt-3" onClick={importData} disabled={loading || !raw.trim()}>{loading ? <><Loader2 size={14} className="animate-spin" /> Đang import...</> : <><FileUp size={14} /> Import an toàn</>}</button></section></div><div className="notice mt-5">Import tối đa 100 dòng mỗi lần. Bài có lịch quá khứ sẽ được đưa về bản nháp để tránh đăng nhầm.</div></div>;
}
