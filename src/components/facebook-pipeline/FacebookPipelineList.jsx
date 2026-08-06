'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Eye, FilePlus2, MoreHorizontal, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

const STATUS = {
  draft: 'Bản nháp', writing: 'Đang soạn', review: 'Chờ duyệt', scheduled: 'Đã lên lịch', publishing: 'Đang xuất bản', published: 'Đã xuất bản', failed: 'Xuất bản thất bại',
};

function formatDate(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

export default function FacebookPipelineList() {
  const { toast } = useToast();
  const [pipelines, setPipelines] = useState(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await fetch('/api/content-pipelines', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không thể tải pipeline.');
      setPipelines(data.pipelines || []);
    } catch (caught) {
      setError(caught.message);
      setPipelines([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => (pipelines || []).filter(item => {
    const needle = query.trim().toLowerCase();
    return (!needle || [item.name, item.sourceContent, item.generatedContent].some(value => String(value || '').toLowerCase().includes(needle))) && (status === 'all' || item.status === status);
  }), [pipelines, query, status]);

  const duplicate = async (id) => {
    setBusyId(id);
    try {
      const response = await fetch(`/api/content-pipelines/${id}/duplicate`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không thể nhân bản pipeline.');
      setPipelines(current => [data.pipeline, ...(current || [])]);
      toast('Đã tạo bản sao pipeline.', 'success');
    } catch (caught) { toast(caught.message, 'error'); } finally { setBusyId(''); }
  };

  const remove = async (item) => {
    if (!window.confirm(`Xóa “${item.name}”? Thao tác này chỉ xóa pipeline, không xóa media gốc.`)) return;
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/content-pipelines/${item.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không thể xóa pipeline.');
      setPipelines(current => current.filter(entry => entry.id !== item.id));
      toast('Đã xóa pipeline.', 'success');
    } catch (caught) { toast(caught.message, 'error'); } finally { setBusyId(''); }
  };

  return <main className="max-w-7xl animate-fadeIn">
    <header className="flex flex-col gap-4 border-b border-dark-800 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="eyebrow">Content / Facebook</p><h1 className="page-title">Facebook Content Pipeline</h1><p className="page-subtitle">Tạo, duyệt và xuất bản nội dung Facebook trong một quy trình thống nhất.</p></div>
      <Link href="/content/facebook/new" className="btn-primary"><FilePlus2 size={17} /> Tạo pipeline mới</Link>
    </header>

    <section className="mt-5 flex flex-col gap-3 rounded-xl border border-dark-800 bg-dark-900/45 p-3 sm:flex-row">
      <label className="relative min-w-0 flex-1"><span className="sr-only">Tìm kiếm pipeline</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dark-500" /><input value={query} onChange={event => setQuery(event.target.value)} className="input-field w-full pl-9" placeholder="Tìm theo tên hoặc nội dung..." /></label>
      <select className="select-field min-w-44" value={status} onChange={event => setStatus(event.target.value)} aria-label="Lọc theo trạng thái"><option value="all">Tất cả trạng thái</option>{Object.entries(STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <button type="button" onClick={load} className="btn-secondary" aria-label="Tải lại danh sách"><RefreshCw size={16} /> Làm mới</button>
    </section>

    {pipelines === null ? <div className="mt-5 grid gap-3">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton-card h-20" />)}</div> : error ? <section className="card mt-5"><div className="empty-state"><p className="empty-state-title">Không thể tải danh sách</p><p className="empty-state-desc">{error}</p><button type="button" className="btn-primary mt-4" onClick={load}>Thử lại</button></div></section> : visible.length === 0 ? <section className="card mt-5"><div className="empty-state"><FilePlus2 size={32} className="mb-3 text-dark-600" /><p className="empty-state-title">{pipelines.length ? 'Không có pipeline phù hợp' : 'Chưa có Facebook Pipeline nào'}</p><p className="empty-state-desc">{pipelines.length ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Bắt đầu bằng chủ đề, sau đó AI sẽ giúp bạn soạn và duyệt bài trước khi đăng.'}</p>{!pipelines.length && <Link className="btn-primary mt-4" href="/content/facebook/new">Tạo pipeline đầu tiên</Link>}</div></section> : <section className="mt-5 overflow-hidden rounded-xl border border-dark-800">
      <div className="hidden grid-cols-[minmax(260px,1.5fr)_120px_120px_160px_1fr_112px] gap-3 border-b border-dark-800 bg-dark-900/70 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-dark-500 lg:grid"><span>Pipeline</span><span>Trạng thái</span><span>Bước</span><span>Lịch đăng</span><span>Cập nhật</span><span>Thao tác</span></div>
      <div className="divide-y divide-dark-800">{visible.map(item => <article key={item.id} className="grid gap-3 px-4 py-4 transition-colors hover:bg-dark-900/40 lg:grid-cols-[minmax(260px,1.5fr)_120px_120px_160px_1fr_112px] lg:items-center lg:px-5"><div className="min-w-0"><Link href={`/content/facebook/${item.id}`} className="font-semibold text-dark-100 hover:text-primary-300">{item.name}</Link><p className="mt-1 line-clamp-2 text-xs leading-5 text-dark-500">{item.generatedContent || item.sourceContent || 'Chưa có nội dung'}</p><p className="mt-2 text-[11px] text-dark-600">Facebook · {item.facebookPageId ? 'Đã chọn Fanpage' : 'Chưa chọn Fanpage'}</p></div><span className={`status-chip w-fit ${item.status === 'published' ? 'status-chip-success' : item.status === 'failed' ? 'border-red-800/60 bg-red-950/25 text-red-300' : 'status-chip-muted'}`}>{STATUS[item.status] || 'Bản nháp'}</span><span className="text-xs text-dark-400">Bước {item.currentStep}/4</span><span className="text-xs text-dark-400">{item.scheduledAt ? formatDate(item.scheduledAt) : 'Chưa đặt lịch'}</span><span className="text-xs text-dark-500">{formatDate(item.updatedAt)}<br />{item.createdBy || 'Bạn'}</span><div className="flex gap-1"><Link href={`/content/facebook/${item.id}`} className="icon-button" aria-label={`Tiếp tục chỉnh sửa ${item.name}`}><Eye size={16} /></Link><button type="button" className="icon-button" disabled={busyId === item.id} onClick={() => duplicate(item.id)} aria-label={`Nhân bản ${item.name}`}><Copy size={15} /></button><button type="button" className="icon-button text-red-300 hover:bg-red-950/40" disabled={busyId === item.id} onClick={() => remove(item)} aria-label={`Xóa ${item.name}`}><Trash2 size={15} /></button><span className="sr-only"><MoreHorizontal /></span></div></article>)}</div>
    </section>}
  </main>;
}
