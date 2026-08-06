'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, ChevronUp, ClipboardCheck, FileText, Image as ImageIcon, Link2, Loader2, PanelsTopLeft, RefreshCw, Save, Settings2, Sparkles, Trash2, Video, X } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

const STEPS = [
  { id: 1, title: 'Kịch bản', hint: 'Chủ đề và nội dung gốc', icon: FileText },
  { id: 2, title: 'Cấu hình', hint: 'Giọng điệu, Fanpage và lịch đăng', icon: Settings2 },
  { id: 3, title: 'Danh sách media', hint: 'Chọn ảnh hoặc video', icon: ImageIcon },
  { id: 4, title: 'Xem trước & xuất bản', hint: 'Duyệt, lên lịch hoặc đăng bài', icon: ClipboardCheck },
];
const OBJECTIVES = [['awareness', 'Tăng nhận diện'], ['engagement', 'Tăng tương tác'], ['product', 'Giới thiệu sản phẩm'], ['leads', 'Thu hút khách hàng tiềm năng'], ['event', 'Thông báo sự kiện'], ['other', 'Mục tiêu khác']];
const TONES = [['professional', 'Chuyên nghiệp'], ['friendly', 'Thân thiện'], ['youthful', 'Trẻ trung'], ['persuasive', 'Thuyết phục'], ['inspiring', 'Truyền cảm hứng'], ['brand', 'Theo Brand Voice']];

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Có lỗi xảy ra. Vui lòng thử lại.');
  return data;
}

function localDateTime(value = new Date()) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function displayDate(value) {
  if (!value) return 'Chưa đặt lịch';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Chưa đặt lịch' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeStyle: 'short' }).format(date);
}

function statusText(status) {
  return { draft: 'Bản nháp', writing: 'Đang soạn', review: 'Chờ duyệt', scheduled: 'Đã lên lịch', publishing: 'Đang xuất bản', published: 'Đã xuất bản', failed: 'Xuất bản thất bại' }[status] || 'Bản nháp';
}

function contentOf(pipeline) { return pipeline?.generatedContent || pipeline?.sourceContent || ''; }

function PipelineStepper({ step, pipeline, onChange }) {
  return <nav className="pipeline-stepper" aria-label="Các bước Facebook Pipeline">{STEPS.map(item => {
    const Icon = item.icon;
    const done = item.id < step && (item.id !== 1 || Boolean(contentOf(pipeline)));
    return <button key={item.id} type="button" onClick={() => onChange(item.id)} aria-current={step === item.id ? 'step' : undefined} className={`pipeline-step ${step === item.id ? 'is-current' : ''} ${done ? 'is-done' : ''}`}><span className="pipeline-step-icon">{done ? <Check size={15} /> : <Icon size={15} />}</span><span><strong>{item.id}. {item.title}</strong><small>{item.hint}</small></span></button>;
  })}</nav>;
}

function SaveStatus({ status, retry }) {
  if (status === 'saving') return <span className="inline-flex items-center gap-1.5 text-xs text-primary-300"><Loader2 size={13} className="animate-spin" /> Đang lưu…</span>;
  if (status === 'error') return <button type="button" onClick={retry} className="inline-flex items-center gap-1.5 text-xs text-red-300 hover:text-red-200"><AlertTriangle size={13} /> Không thể lưu · Thử lại</button>;
  return <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300"><CheckCircle2 size={13} /> Đã lưu</span>;
}

function Dialog({ title, children, onClose }) {
  useEffect(() => { const onKey = event => event.key === 'Escape' && onClose(); window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose]);
  return <div className="fixed inset-0 z-[100] flex items-end bg-black/60 p-4 sm:items-center sm:justify-center" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="pipeline-dialog-title" className="w-full max-w-md rounded-xl border border-dark-700 bg-dark-950 p-5 shadow-2xl"><div className="flex items-start justify-between gap-4"><h2 id="pipeline-dialog-title" className="text-lg font-semibold text-white">{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Đóng hộp thoại"><X size={16} /></button></div>{children}</section></div>;
}

export default function FacebookPipelineWorkspace() {
  const { toast } = useToast();
  const params = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const pipelineId = String(params.pipelineId || '');
  const [pipeline, setPipeline] = useState(null);
  const [pages, setPages] = useState([]);
  const [files, setFiles] = useState([]);
  const [mediaError, setMediaError] = useState('');
  const [showLibrary, setShowLibrary] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState('saved');
  const [dirty, setDirty] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [draggedId, setDraggedId] = useState('');
  const pipelineRef = useRef(null);

  useEffect(() => { pipelineRef.current = pipeline; }, [pipeline]);

  const load = useCallback(async () => {
    if (!pipelineId) return;
    setLoading(true); setError('');
    try {
      const [pipelineData, pageData] = await Promise.all([
        request(`/api/content-pipelines/${pipelineId}`),
        fetch('/api/facebook/pages', { cache: 'no-store' }).then(async response => ({ ok: response.ok, ...(await response.json().catch(() => ({})))})).catch(() => ({ ok: false })),
      ]);
      setPipeline(pipelineData.pipeline);
      setPages(pageData.ok ? pageData.accounts || [] : []);
      setSaveState('saved'); setDirty(false);
    } catch (caught) { setError(caught.message); } finally { setLoading(false); }
  }, [pipelineId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const hasUnsaved = event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', hasUnsaved);
    return () => window.removeEventListener('beforeunload', hasUnsaved);
  }, [dirty]);

  const save = useCallback(async (showToast = false) => {
    const current = pipelineRef.current;
    if (!current) return null;
    setSaveState('saving');
    try {
      const data = await request(`/api/content-pipelines/${current.id}`, { method: 'PATCH', body: JSON.stringify({ expectedVersion: current.version, patch: { name: current.name, status: current.status === 'failed' ? 'draft' : current.status, currentStep: current.currentStep, sourceContent: current.sourceContent, generatedContent: current.generatedContent, variants: current.variants, selectedVariant: current.selectedVariant, objective: current.objective, tone: current.tone, language: current.language, contentLength: current.contentLength, postFormat: current.postFormat, facebookPageId: current.facebookPageId, scheduledAt: current.scheduledAt, scheduledTimezone: current.scheduledTimezone, linkUrl: current.linkUrl, cta: current.cta, hashtags: current.hashtags } }) });
      setPipeline(data.pipeline); setDirty(false); setSaveState('saved');
      if (showToast) toast('Đã lưu bản nháp.', 'success');
      return data.pipeline;
    } catch (caught) { setSaveState('error'); toast(caught.message, 'error'); return null; }
  }, [toast]);

  useEffect(() => {
    if (!dirty || !pipeline) return undefined;
    const timer = window.setTimeout(() => { save(false); }, 900);
    return () => window.clearTimeout(timer);
  }, [dirty, pipeline, save]);

  const change = (patch) => { setPipeline(current => ({ ...current, ...patch })); setDirty(true); };
  const setStep = (next) => { change({ currentStep: next }); router.replace(`/content/facebook/${pipelineId}?step=${next}`, { scroll: false }); };
  const step = Math.min(4, Math.max(1, Number(search.get('step')) || pipeline?.currentStep || 1));

  const next = () => {
    if (step === 1 && !contentOf(pipeline).trim()) { toast('Hãy nhập chủ đề hoặc nội dung trước khi tiếp tục.', 'error'); return; }
    setStep(Math.min(4, step + 1));
  };

  const generate = async () => {
    if (!pipeline.sourceContent.trim()) { toast('Hãy nhập chủ đề hoặc nội dung gốc trước.', 'error'); return; }
    if (pipeline.generatedContent && !window.confirm('Tạo lại sẽ thay bản AI hiện tại. Nội dung bạn đang tự chỉnh sẽ không bị ghi đè nếu bạn hủy. Tiếp tục?')) return;
    setGenerating(true);
    try {
      const data = await request(`/api/content-pipelines/${pipeline.id}/generate`, { method: 'POST', body: JSON.stringify({ expectedVersion: pipeline.version }) });
      setPipeline(data.pipeline); setDirty(false); setSaveState('saved'); toast('AI đã tạo 3 phương án để bạn chọn.', 'success');
    } catch (caught) { toast(caught.message, 'error'); } finally { setGenerating(false); }
  };

  const loadMedia = async () => {
    setShowLibrary(true); setMediaError('');
    try { const data = await request(`/api/content-pipelines/${pipeline.id}/media`); setFiles(data.files || []); } catch (caught) { setMediaError(caught.message); }
  };
  const addMedia = async (fileId) => {
    try { const data = await request(`/api/content-pipelines/${pipeline.id}/media`, { method: 'POST', body: JSON.stringify({ fileId, expectedVersion: pipeline.version }) }); setPipeline(data.pipeline); setDirty(false); toast('Đã thêm media vào bài viết.', 'success'); } catch (caught) { toast(caught.message, 'error'); }
  };
  const removeMedia = async (mediaId) => {
    try { const data = await request(`/api/content-pipelines/${pipeline.id}/media/${encodeURIComponent(mediaId)}`, { method: 'DELETE' }); setPipeline(data.pipeline); setDirty(false); } catch (caught) { toast(caught.message, 'error'); }
  };
  const reorder = async (order) => {
    try { const data = await request(`/api/content-pipelines/${pipeline.id}/media/reorder`, { method: 'PATCH', body: JSON.stringify({ order, expectedVersion: pipeline.version }) }); setPipeline(data.pipeline); setDirty(false); } catch (caught) { toast(caught.message, 'error'); }
  };
  const moveMedia = (id, direction) => { const ids = pipeline.media.map(item => item.id); const from = ids.indexOf(id); const to = from + direction; if (to < 0 || to >= ids.length) return; [ids[from], ids[to]] = [ids[to], ids[from]]; reorder(ids); };

  const choosePage = async (pageId) => {
    try { await request('/api/facebook/pages', { method: 'POST', body: JSON.stringify({ pageId }) }); change({ facebookPageId: pageId }); toast('Đã chọn Fanpage cho pipeline.', 'success'); } catch (caught) { toast(caught.message, 'error'); }
  };
  const reset = async () => {
    setActionBusy(true);
    try { const data = await request(`/api/content-pipelines/${pipeline.id}/reset`, { method: 'POST', body: JSON.stringify({ confirm: true, expectedVersion: pipeline.version }) }); setPipeline(data.pipeline); setDirty(false); setDialog(null); router.replace(`/content/facebook/${pipeline.id}?step=1`); toast('Đã đặt lại pipeline. Media gốc và kết nối Facebook vẫn được giữ nguyên.', 'success'); } catch (caught) { toast(caught.message, 'error'); } finally { setActionBusy(false); }
  };
  const prepareAction = async (type) => { const saved = await save(false); if (!saved) return; setDialog(type); };
  const executeAction = async () => {
    const type = dialog;
    setActionBusy(true);
    try { const data = await request(`/api/content-pipelines/${pipeline.id}/${type}`, { method: 'POST', body: JSON.stringify({ confirm: true, expectedVersion: pipeline.version }) }); setPipeline(data.pipeline); setDirty(false); setDialog(null); toast(type === 'publish' ? 'Facebook đã xác nhận bài viết được xuất bản.' : 'Đã đưa bài viết vào lịch đăng.', 'success'); } catch (caught) { toast(caught.message, 'error'); } finally { setActionBusy(false); }
  };

  const selectedPage = pages.find(item => String(item.id) === String(pipeline?.facebookPageId));
  const checklist = useMemo(() => [
    ['Đã chọn Fanpage', Boolean(pipeline?.facebookPageId)], ['Nội dung không rỗng', Boolean(contentOf(pipeline).trim())], ['Media hợp lệ', pipeline?.media?.length <= 1], ['Lịch đăng hợp lệ', !pipeline?.scheduledAt || new Date(pipeline.scheduledAt).getTime() > Date.now()], ['Kết nối Facebook còn hiệu lực', pages.length > 0], ['Sẵn sàng xuất bản', Boolean(pipeline?.facebookPageId && contentOf(pipeline).trim() && pages.length > 0)],
  ], [pipeline, pages.length]);

  if (loading) return <main className="max-w-7xl"><div className="skeleton-card h-16 mb-4" /><div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4"><div className="skeleton-card h-80" /><div className="skeleton-card h-[540px]" /></div></main>;
  if (error || !pipeline) return <main className="max-w-3xl"><section className="card"><div className="empty-state"><AlertTriangle size={32} className="mb-3 text-amber-300" /><p className="empty-state-title">Không thể mở Facebook Pipeline</p><p className="empty-state-desc">{error || 'Pipeline không tồn tại hoặc bạn không có quyền truy cập.'}</p><div className="mt-4 flex gap-2"><button type="button" className="btn-primary" onClick={load}>Thử lại</button><Link className="btn-secondary" href="/content/facebook">Quay lại danh sách</Link></div></div></section></main>;

  const formatContent = contentOf(pipeline);
  return <main className="pipeline-v2 animate-fadeIn">
    <header className="pipeline-v2-header"><div className="flex min-w-0 items-center gap-3"><Link href="/content/facebook" className="icon-button" aria-label="Quay lại danh sách pipeline"><ArrowLeft size={17} /></Link><span className="pipeline-v2-mark">W</span><div className="min-w-0"><input aria-label="Tên pipeline" value={pipeline.name} onChange={event => change({ name: event.target.value })} className="pipeline-title-input" /><div className="mt-1 flex items-center gap-2"><span className="pipeline-platform">Facebook</span><SaveStatus status={saveState} retry={() => save(true)} /></div></div></div><div className="flex flex-wrap items-center justify-end gap-2"><button type="button" className="btn-secondary text-xs" onClick={() => setDialog('reset')}>Đặt lại dự án</button><button type="button" className="btn-secondary text-xs" disabled={saveState === 'saving'} onClick={() => save(true)}><Save size={14} /> Lưu nháp</button></div></header>
    <div className="pipeline-v2-layout mt-4"><aside><PipelineStepper step={step} pipeline={pipeline} onChange={setStep} /></aside><section className="min-w-0">
      {step === 1 && <section className="pipeline-v2-surface"><p className="eyebrow">Bước 1 · Kịch bản</p><h1 className="mt-1 text-2xl font-bold text-white">Bạn muốn chia sẻ điều gì?</h1><p className="mt-2 text-sm leading-6 text-dark-400">Nhập chủ đề, ý tưởng hoặc nội dung gốc. AI sẽ tạo bản nháp để bạn xem lại trước khi xuất bản.</p><div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]"><div><label className="field-label" htmlFor="pipeline-source">Chủ đề hoặc nội dung gốc</label><textarea id="pipeline-source" className="textarea-field min-h-56" maxLength={12000} value={pipeline.sourceContent} onChange={event => change({ sourceContent: event.target.value })} placeholder="Ví dụ: Ra mắt sản phẩm mới, ưu đãi cuối tuần hoặc câu chuyện thương hiệu…" /><p className="mt-2 text-right text-[11px] text-dark-500">{pipeline.sourceContent.length.toLocaleString('vi-VN')}/12.000 ký tự</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn-primary" disabled={generating || !pipeline.sourceContent.trim()} onClick={generate}>{generating ? <><Loader2 size={15} className="animate-spin" /> Đang tạo…</> : <><Sparkles size={15} /> Tạo bằng AI</>}</button><button type="button" className="btn-secondary" onClick={() => save(true)}>Lưu nháp</button></div></div><aside className="space-y-4 border-l border-dark-800 pl-0 xl:pl-5"><fieldset><legend className="field-label">Mục tiêu bài viết</legend><select className="select-field w-full" value={pipeline.objective} onChange={event => change({ objective: event.target.value })}>{OBJECTIVES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></fieldset><fieldset><legend className="field-label">Giọng điệu</legend><select className="select-field w-full" value={pipeline.tone} onChange={event => change({ tone: event.target.value })}>{TONES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></fieldset><fieldset><legend className="field-label">Độ dài</legend><select className="select-field w-full" value={pipeline.contentLength} onChange={event => change({ contentLength: event.target.value })}><option value="short">Ngắn</option><option value="medium">Vừa</option><option value="long">Dài</option></select></fieldset><fieldset><legend className="field-label">Ngôn ngữ</legend><select className="select-field w-full" value={pipeline.language} onChange={event => change({ language: event.target.value })}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></fieldset></aside></div>{pipeline.variants?.length > 0 && <div className="mt-6 border-t border-dark-800 pt-5"><div className="flex items-center justify-between"><div><h2 className="text-base font-semibold text-white">Bản AI đề xuất</h2><p className="mt-1 text-xs text-dark-500">Chọn một phiên bản rồi chỉnh sửa trực tiếp. WangHie không tự ghi đè bản bạn đã sửa.</p></div><button type="button" className="btn-secondary text-xs" disabled={generating} onClick={generate}><RefreshCw size={14} /> Tạo lại</button></div><div className="mt-4 grid gap-3 lg:grid-cols-3">{pipeline.variants.map((variant, index) => <button type="button" key={`${index}-${variant.slice(0, 20)}`} onClick={() => change({ selectedVariant: index, generatedContent: variant, status: 'writing' })} className={`rounded-lg border p-3 text-left transition-colors ${pipeline.selectedVariant === index ? 'border-primary-600 bg-primary-950/25' : 'border-dark-800 bg-dark-950/30 hover:border-dark-700'}`}><span className="text-[10px] font-semibold uppercase tracking-wider text-primary-300">Phương án {index + 1}</span><p className="mt-2 line-clamp-6 whitespace-pre-wrap text-xs leading-5 text-dark-300">{variant}</p></button>)}</div><label className="field-label mt-5" htmlFor="pipeline-generated">Nội dung bạn sẽ đăng</label><textarea id="pipeline-generated" className="textarea-field min-h-72" maxLength={20000} value={pipeline.generatedContent} onChange={event => change({ generatedContent: event.target.value, selectedVariant: null, status: 'writing' })} /><ContentStructure content={pipeline.generatedContent} /></div>}</section>}
      {step === 2 && <section className="pipeline-v2-surface"><p className="eyebrow">Bước 2 · Cấu hình</p><h1 className="mt-1 text-2xl font-bold text-white">Thiết lập bài đăng</h1><p className="mt-2 text-sm text-dark-400">Bạn có thể soạn và lưu bản nháp ngay cả khi chưa kết nối Facebook. Kết nối chỉ cần thiết khi đăng hoặc lên lịch.</p><div className="mt-6 grid gap-6 xl:grid-cols-2"><section><h2 className="text-sm font-semibold text-white">Fanpage</h2>{pages.length ? <><label className="field-label mt-3" htmlFor="facebook-page">Chọn Fanpage</label><select id="facebook-page" className="select-field w-full" value={pipeline.facebookPageId || ''} onChange={event => choosePage(event.target.value)}><option value="">Chọn Fanpage để xuất bản</option>{pages.map(page => <option key={page.id} value={page.id}>{page.name || page.id}</option>)}</select>{selectedPage && <p className="mt-2 text-xs text-emerald-300">Đã sẵn sàng: {selectedPage.name || selectedPage.id}</p>}</> : <div className="mt-3 rounded-lg border border-amber-800/50 bg-amber-950/15 p-4"><p className="text-sm text-amber-100">Chưa có kết nối Facebook hoạt động.</p><p className="mt-1 text-xs leading-5 text-dark-400">Bạn vẫn có thể tiếp tục tạo và lưu nháp. Hãy kết nối trước khi xuất bản.</p><Link href="/connections" className="btn-secondary mt-3 text-xs">Kết nối Facebook</Link></div>}</section><section><h2 className="text-sm font-semibold text-white">Định dạng & lịch xuất bản</h2><label className="field-label mt-3" htmlFor="post-format">Định dạng nội dung</label><select id="post-format" className="select-field w-full" value={pipeline.postFormat} onChange={event => change({ postFormat: event.target.value })}><option value="text">Bài viết văn bản</option><option value="image">Một ảnh</option><option value="video">Video</option></select><p className="mt-2 text-xs text-dark-500">Carousel/Reel sẽ chỉ mở khi Facebook API của workspace hỗ trợ đầy đủ.</p><label className="field-label mt-4" htmlFor="pipeline-schedule">Lên lịch (tùy chọn)</label><input id="pipeline-schedule" type="datetime-local" min={localDateTime()} className="input-field w-full" value={pipeline.scheduledAt ? localDateTime(pipeline.scheduledAt) : ''} onChange={event => change({ scheduledAt: event.target.value ? new Date(event.target.value).toISOString() : null })} /><p className="mt-2 text-xs text-dark-500">Múi giờ: {pipeline.scheduledTimezone || 'Asia/Ho_Chi_Minh'}. Để trống nếu muốn đăng ngay sau khi duyệt.</p></section><section><label className="field-label" htmlFor="pipeline-cta">CTA</label><input id="pipeline-cta" className="input-field w-full" maxLength={300} value={pipeline.cta} onChange={event => change({ cta: event.target.value })} placeholder="Ví dụ: Nhắn tin để được tư vấn" /></section><section><label className="field-label" htmlFor="pipeline-link">Liên kết (tùy chọn)</label><div className="relative"><Link2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500" /><input id="pipeline-link" type="url" className="input-field w-full pl-9" maxLength={2000} value={pipeline.linkUrl} onChange={event => change({ linkUrl: event.target.value })} placeholder="https://…" /></div><label className="field-label mt-4" htmlFor="pipeline-hashtags">Hashtag</label><input id="pipeline-hashtags" className="input-field w-full" maxLength={1000} value={pipeline.hashtags} onChange={event => change({ hashtags: event.target.value })} placeholder="#WangHie #ContentMarketing" /></section></div></section>}
      {step === 3 && <section className="pipeline-v2-surface"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="eyebrow">Bước 3 · Danh sách media</p><h1 className="mt-1 text-2xl font-bold text-white">Chọn hình ảnh hoặc video</h1><p className="mt-2 text-sm text-dark-400">Dùng media từ Google Drive đã kết nối. Bỏ media ở đây không xóa tệp gốc trong thư viện.</p></div><button type="button" className="btn-secondary" onClick={loadMedia}><ImageIcon size={15} /> Mở thư viện Drive</button></div>{pipeline.media.length ? <SortableMedia items={pipeline.media} draggedId={draggedId} setDraggedId={setDraggedId} onMove={moveMedia} onReorder={reorder} onRemove={removeMedia} /> : <div className="mt-6 rounded-lg border border-dashed border-dark-700 py-12 text-center"><ImageIcon size={30} className="mx-auto text-dark-600" /><p className="mt-3 text-sm font-medium text-dark-300">Chưa có media được chọn</p><p className="mt-1 text-xs text-dark-500">Bài viết văn bản vẫn có thể được duyệt và xuất bản.</p></div>}{showLibrary && <section className="mt-6 border-t border-dark-800 pt-5"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-white">Thư viện Google Drive</h2><button type="button" className="icon-button" onClick={() => setShowLibrary(false)} aria-label="Đóng thư viện"><X size={16} /></button></div>{mediaError ? <div className="mt-3 rounded-lg border border-amber-800/50 bg-amber-950/15 p-4 text-sm text-amber-100">{mediaError}<Link href="/connections" className="ml-2 underline">Thiết lập kết nối</Link></div> : <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{files.map(file => { const selected = pipeline.media.some(item => item.id === file.id); return <button type="button" key={file.id} disabled={selected} onClick={() => addMedia(file.id)} className={`overflow-hidden rounded-lg border p-2 text-left transition-colors ${selected ? 'border-primary-700 bg-primary-950/20 opacity-70' : 'border-dark-800 hover:border-primary-700'}`}><div className="aspect-video overflow-hidden rounded bg-dark-900">{file.thumbnail ? <img src={file.thumbnail} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="flex h-full items-center justify-center text-dark-600">{file.isVideo ? <Video size={22} /> : <ImageIcon size={22} />}</span>}</div><p className="mt-2 truncate text-xs font-medium text-dark-200">{file.name}</p><p className="mt-1 text-[11px] text-dark-500">{file.isVideo ? 'Video' : 'Hình ảnh'}{selected ? ' · Đã chọn' : ''}</p></button>; })}</div>}</section>}</section>}
      {step === 4 && <section className="pipeline-v2-surface"><p className="eyebrow">Bước 4 · Xem trước & xuất bản</p><h1 className="mt-1 text-2xl font-bold text-white">Duyệt và xuất bản</h1><p className="mt-2 text-sm text-dark-400">Chỉ sau khi bạn xác nhận, WangHie mới gọi Facebook để đăng bài hoặc đưa vào lịch.</p><div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]"><FacebookPreview pipeline={pipeline} page={selectedPage} content={formatContent} /><aside className="rounded-xl border border-dark-800 bg-dark-950/30 p-4"><h2 className="text-sm font-semibold text-white">Kiểm tra trước xuất bản</h2><ul className="mt-4 space-y-3">{checklist.map(([label, ok]) => <li key={label} className="flex gap-2 text-xs"><span className={ok ? 'text-emerald-300' : 'text-amber-300'}>{ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}</span><span className="text-dark-300">{label}</span></li>)}</ul>{pipeline.failureReasonSafe && <p className="mt-4 rounded-lg border border-red-900/50 bg-red-950/25 p-3 text-xs leading-5 text-red-200">Lần gần nhất: {pipeline.failureReasonSafe}</p>}<div className="mt-5 space-y-2"><button type="button" className="btn-secondary w-full justify-center" onClick={() => setStep(3)}>Quay lại chỉnh sửa</button><button type="button" className="btn-secondary w-full justify-center" onClick={() => save(true)}>Lưu nháp</button>{pipeline.scheduledAt ? <button type="button" className="btn-primary w-full justify-center" disabled={!checklist.every(item => item[1]) || actionBusy} onClick={() => prepareAction('schedule')}>Lên lịch đăng</button> : <button type="button" className="btn-primary w-full justify-center" disabled={!checklist.every(item => item[1]) || actionBusy} onClick={() => prepareAction('publish')}>Đăng ngay</button>}</div></aside></div></section>}
      <footer className="pipeline-v2-actions"><button type="button" className="btn-secondary" disabled={step === 1} onClick={() => setStep(step - 1)}><ArrowLeft size={15} /> Quay lại</button>{step < 4 ? <button type="button" className="btn-primary" onClick={next}>Tiếp tục <ArrowRight size={15} /></button> : null}</footer>
    </section></div>
    {dialog === 'reset' && <Dialog title="Đặt lại dự án?" onClose={() => !actionBusy && setDialog(null)}><p className="mt-3 text-sm leading-6 text-dark-300">Nội dung, cấu hình và lựa chọn media của pipeline này sẽ bị xóa. Tệp gốc trong Drive, kết nối Facebook và workspace không bị ảnh hưởng.</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={actionBusy} onClick={() => setDialog(null)}>Hủy</button><button type="button" className="btn-danger" autoFocus disabled={actionBusy} onClick={reset}>{actionBusy ? 'Đang đặt lại…' : 'Đặt lại dự án'}</button></div></Dialog>}
    {(dialog === 'publish' || dialog === 'schedule') && <Dialog title={dialog === 'publish' ? 'Xác nhận đăng bài' : 'Xác nhận lên lịch'} onClose={() => !actionBusy && setDialog(null)}><p className="mt-3 text-sm leading-6 text-dark-300">{dialog === 'publish' ? 'Bạn sắp đăng bài lên' : 'Bài viết sẽ được đưa vào hàng đợi đăng lúc'} <strong className="text-dark-100">{selectedPage?.name || 'Fanpage đã chọn'}</strong>{dialog === 'schedule' ? ` · ${displayDate(pipeline.scheduledAt)}.` : '.'}</p><p className="mt-3 line-clamp-3 rounded-lg border border-dark-800 bg-dark-950/50 p-3 text-xs leading-5 text-dark-400">{formatContent || 'Chưa có nội dung'}</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={actionBusy} onClick={() => setDialog(null)}>Hủy</button><button type="button" className="btn-primary" autoFocus disabled={actionBusy} onClick={executeAction}>{actionBusy ? <><Loader2 size={14} className="animate-spin" /> Đang xử lý…</> : dialog === 'publish' ? 'Xác nhận đăng ngay' : 'Xác nhận lên lịch'}</button></div></Dialog>}
  </main>;
}

function ContentStructure({ content }) {
  if (!content) return null;
  const parts = content.split(/\n+/).map(item => item.trim()).filter(Boolean);
  const labels = ['Mở đầu', 'Nội dung chính', 'Thông điệp', 'Kêu gọi hành động', 'Hashtag'];
  return <section className="mt-5 rounded-lg border border-dark-800 bg-dark-950/30 p-4"><h2 className="text-sm font-semibold text-white">Cấu trúc bài viết</h2><div className="mt-3 space-y-2">{parts.slice(0, 5).map((part, index) => <div key={`${index}-${part.slice(0, 12)}`} className="flex gap-3"><span className="w-24 shrink-0 text-[11px] font-medium text-primary-300">{labels[index] || 'Nội dung'}</span><p className="text-xs leading-5 text-dark-400">{part}</p></div>)}</div></section>;
}

function SortableMedia({ items, draggedId, setDraggedId, onMove, onReorder, onRemove }) {
  return <ol className="mt-6 space-y-3">{items.map((item, index) => <li key={item.id} draggable onDragStart={() => setDraggedId(item.id)} onDragOver={event => event.preventDefault()} onDrop={() => { if (!draggedId || draggedId === item.id) return; const ids = items.map(media => media.id); const from = ids.indexOf(draggedId); const to = ids.indexOf(item.id); ids.splice(to, 0, ids.splice(from, 1)[0]); onReorder(ids); setDraggedId(''); }} className="flex items-center gap-3 rounded-lg border border-dark-800 bg-dark-950/30 p-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-dark-800 text-xs font-semibold text-dark-400">{index + 1}</span><div className="h-12 w-16 shrink-0 overflow-hidden rounded bg-dark-900">{item.thumbnail ? <img src={item.thumbnail} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-dark-600">{item.isVideo ? <Video size={18} /> : <ImageIcon size={18} />}</span>}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-dark-200">{item.name}</p><p className="mt-1 text-[11px] text-dark-500">{item.isVideo ? 'Video' : 'Hình ảnh'} · {item.mimeType || 'Định dạng chưa xác định'}</p></div><div className="flex gap-1"><button type="button" className="icon-button" disabled={index === 0} onClick={() => onMove(item.id, -1)} aria-label={`Đưa ${item.name} lên`}><ChevronUp size={16} /></button><button type="button" className="icon-button" disabled={index === items.length - 1} onClick={() => onMove(item.id, 1)} aria-label={`Đưa ${item.name} xuống`}><ChevronDown size={16} /></button><button type="button" className="icon-button text-red-300 hover:bg-red-950/30" onClick={() => onRemove(item.id)} aria-label={`Bỏ ${item.name} khỏi bài viết`}><Trash2 size={16} /></button></div></li>)}</ol>;
}

function FacebookPreview({ pipeline, page, content }) {
  const first = pipeline.media[0];
  return <section className="rounded-xl border border-dark-800 bg-dark-950/30 p-4"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-white">Bản xem trước</h2><span className="text-[11px] text-dark-500">Kết quả Facebook có thể khác nhẹ</span></div><article className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-white p-4 text-slate-900"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877f2] text-sm font-bold text-white">F</span><div><p className="text-sm font-semibold">{page?.name || 'Fanpage của bạn'}</p><p className="text-[11px] text-slate-500">{pipeline.scheduledAt ? displayDate(pipeline.scheduledAt) : 'Bản xem trước · Công khai'}</p></div></div><p className="mt-4 whitespace-pre-wrap text-sm leading-6">{content || 'Nội dung bài viết sẽ hiển thị tại đây.'}</p>{pipeline.linkUrl && <p className="mt-3 truncate text-xs text-[#1877f2]">{pipeline.linkUrl}</p>}{first && <div className="mt-4 aspect-video overflow-hidden rounded-md bg-slate-100">{first.thumbnail ? <img src={first.thumbnail} alt={first.altText || first.name} className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-sm text-slate-500">{first.isVideo ? 'Video' : 'Hình ảnh'} · {first.name}</span>}</div>}<div className="mt-4 flex justify-between border-t border-slate-200 pt-3 text-xs font-medium text-slate-500"><span>Thích</span><span>Bình luận</span><span>Chia sẻ</span></div></article></section>;
}
