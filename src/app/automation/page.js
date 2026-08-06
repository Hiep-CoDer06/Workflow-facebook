'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock3,
  Database,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Video,
  Zap,
} from 'lucide-react';

const DEFAULT_CONFIG = {
  enabled: false,
  mode: 'approve_first',
  createVideoIfMissing: true,
  maxRowsPerRun: 3,
  maxVideosPerDay: 10,
  maxPostsPerDay: 5,
  minGapMinutes: 30,
  scheduleStart: '08:00',
  scheduleEnd: '22:00',
  timezone: 'Asia/Ho_Chi_Minh',
  skipWeekends: false,
  qualityGateEnabled: true,
  qualityThreshold: 70,
  fallbackMode: 'pause',
  onlyStatuses: ['chờ đăng', 'pending', 'đã duyệt', 'approved'],
  requiredTag: '',
  promptTemplate: '',
  visualStyle: 'clean social reel',
  brandName: 'WangHie',
  brandColors: '',
  aspectRatio: '9:16',
  duration: 8,
  scheduleStrategy: 'fixed',
  smartScheduleEnabled: false,
  smartWindowMinutes: 60,
  variantCount: 1,
  variantStyles: [],
  remixEnabled: false,
  remixMode: 'approve_first',
  remixCount: 3,
  aiQualityGateEnabled: false,
  aiQualityThreshold: 70,
};

const MODES = {
  create_only: {
    title: 'Chỉ tạo video',
    description: 'Tạo video và lưu Drive. Không đăng Facebook.',
    icon: Video,
  },
  approve_first: {
    title: 'Duyệt trước',
    description: 'Tạo video rồi chờ bạn duyệt trong Sheet.',
    icon: ShieldCheck,
  },
  fully_automatic: {
    title: 'Tự động hoàn toàn',
    description: 'Tạo video và đăng theo các giới hạn an toàn.',
    icon: Zap,
  },
};

export default function AutomationPage() {
  const [data, setData] = useState(null);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [message, setMessage] = useState('');
  const [variantText, setVariantText] = useState('');
  const [notification, setNotification] = useState({ provider: 'webhook', url: '', chatId: '' });
  const previousStatuses = useRef(new Map());

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/automation', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể tải Auto Campaign.');
      setData(result);
      setConfig(current => ({ ...current, ...result.campaign.config, enabled: result.campaign.enabled }));
      setVariantText((result.campaign.config.variantStyles || [])
        .map(item => `${item.visualStyle || ''} | ${item.aspectRatio || '9:16'} | ${item.promptTemplate || ''}`)
        .join('\n'));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!config.enabled) return undefined;
    const timer = window.setInterval(load, 10_000);
    return () => window.clearInterval(timer);
  }, [config.enabled]);

  useEffect(() => {
    if (!data?.jobs || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    data.jobs.forEach(job => {
      const previous = previousStatuses.current.get(job.id);
      if (previous && previous !== job.status) {
        new Notification(`WangHie · Dòng ${job.row_index}`, { body: `${previous} → ${job.status}` });
      }
      previousStatuses.current.set(job.id, job.status);
    });
  }, [data]);

  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));

  const save = async (enabled = config.enabled) => {
    setSaving(true);
    setMessage('');
    try {
      const variantStyles = variantText
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map(line => {
          const [visualStyle = '', aspectRatio = '9:16', promptTemplate = ''] = line.split('|').map(value => value.trim());
          return { visualStyle, aspectRatio, promptTemplate };
        });
      const response = await fetch('/api/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          enabled,
          variantStyles,
          onlyStatuses: Array.isArray(config.onlyStatuses)
            ? config.onlyStatuses
            : String(config.onlyStatuses || '').split(','),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể lưu cấu hình.');
      setMessage(enabled ? 'Auto Campaign đã được kích hoạt.' : 'Cấu hình đã được lưu.');
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  const runNow = async () => {
    setRunning(true);
    setMessage('Đang đọc Sheet và xử lý các dòng đủ điều kiện...');
    try {
      const response = await fetch('/api/automation/run', { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể chạy automation.');
      setMessage(`Đã xử lý ${result.processed || 0} dòng.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setRunning(false);
    }
  };

  const analyzeSlots = async () => {
    setAnalyzing(true);
    setMessage('Đang phân tích engagement trên Facebook...');
    try {
      const response = await fetch('/api/automation/optimal-slots', { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể phân tích optimal slots.');
      setMessage(`Đã phân tích ${result.analyzedPosts || 0} bài và cập nhật giờ đăng tối ưu.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const saveNotification = async () => {
    try {
      const response = await fetch('/api/automation/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notification),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể lưu kênh thông báo.');
      setMessage(`Đã lưu kênh ${notification.provider}.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const statusText = Array.isArray(config.onlyStatuses) ? config.onlyStatuses.join(', ') : config.onlyStatuses;
  const usage = data?.usage || {};
  const topSlots = useMemo(
    () => (data?.optimalSlots || []).slice().sort((a, b) => b.score - a.score).slice(0, 6),
    [data],
  );
  const activeRun = data?.runs?.[0];
  const runProgress = activeRun?.total_jobs
    ? Math.round((activeRun.completed_jobs || 0) / activeRun.total_jobs * 100)
    : 0;
  const missingConnections = [
    !data?.prerequisites?.facebook && 'Facebook Page',
    !data?.prerequisites?.google && 'Google Sheets',
    !data?.prerequisites?.sheet && 'Sheet ID',
    !data?.prerequisites?.driveFolder && 'Drive folder',
    !data?.prerequisites?.gemini && 'Gemini / Veo',
  ].filter(Boolean);

  if (loading && !data) {
    return (
      <div className="max-w-7xl">
        <div className="skeleton-card h-44" />
        <div className="grid lg:grid-cols-[1.3fr_0.7fr] gap-5 mt-5">
          <div className="skeleton-card h-[520px]" />
          <div className="skeleton-card h-[420px]" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl animate-fadeIn space-y-5">
      <header className="relative overflow-hidden rounded-2xl border border-primary-800/40 bg-dark-900 p-6 md:p-8">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary-500/15 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <p className="eyebrow">Sheet → video → Facebook</p>
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <h1 className="page-title">Auto Campaign</h1>
              <StatusPill active={config.enabled} />
            </div>
            <p className="page-subtitle max-w-2xl mt-3">Đọc nội dung từ Sheet, tạo video, kiểm tra chất lượng và đăng đúng lịch.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={runNow} disabled={running}>
              {running ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
              Chạy ngay
            </button>
            <button className="btn-primary" onClick={() => save(!config.enabled)} disabled={saving}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />}
              {config.enabled ? 'Tạm dừng Auto' : 'Kích hoạt Auto'}
            </button>
          </div>
        </div>
      </header>

      {message && <div className="notice" role="status" aria-live="polite">{message}</div>}

      <section aria-label="Trạng thái kết nối" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <ConnectionCard icon={<span className="text-blue-300 font-bold text-xs">f</span>} label="Facebook" ready={data?.prerequisites?.facebook} />
        <ConnectionCard icon={<FileSpreadsheet size={17} />} label="Google Sheets" ready={data?.prerequisites?.google} />
        <ConnectionCard icon={<FileCheck2 size={17} />} label="Sheet ID" ready={data?.prerequisites?.sheet} />
        <ConnectionCard icon={<FolderOpen size={17} />} label="Drive folder" ready={data?.prerequisites?.driveFolder} />
        <ConnectionCard icon={<Video size={17} />} label="Gemini / Veo" ready={data?.prerequisites?.gemini} />
      </section>

      {missingConnections.length > 0 && (
        <div className="soft-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-amber-800/40 bg-amber-500/[0.05]" role="note">
          <div className="flex items-start gap-3">
            <CircleAlert size={18} className="mt-0.5 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-medium text-amber-100">Còn {missingConnections.length} kết nối cần hoàn tất</p>
              <p className="text-xs text-dark-400 mt-1">{missingConnections.join(' · ')}. Bạn vẫn có thể lưu cấu hình trước.</p>
            </div>
          </div>
          <Link href="/connections" className="btn-secondary text-xs shrink-0">Mở Kết nối <ExternalLink size={14} /></Link>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)] items-start">
        <main className="space-y-5">
          <section className="card">
            <SectionTitle icon={<Sparkles size={17} />} eyebrow="Thiết lập nhanh" title="Chọn cách Auto Campaign hoạt động" detail="Chỉ cần chọn một chế độ, phần còn lại dùng cấu hình an toàn mặc định." />
            <div className="grid gap-3 md:grid-cols-3 mt-5">
              {Object.entries(MODES).map(([value, mode]) => {
                const Icon = mode.icon;
                const selected = config.mode === value;
                return (
                  <button
                    type="button"
                    key={value}
                    onClick={() => update('mode', value)}
                    className={`text-left rounded-xl border p-4 min-h-[132px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 ${selected ? 'border-primary-400 bg-primary-500/10 shadow-[0_0_0_1px_rgba(96,165,250,0.15)]' : 'border-dark-700 bg-dark-900/50 hover:border-dark-500'}`}
                    aria-pressed={selected}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`h-9 w-9 rounded-lg flex items-center justify-center ${selected ? 'bg-primary-500/20 text-primary-200' : 'bg-dark-800 text-dark-400'}`}><Icon size={17} /></span>
                      {selected && <CheckCircle2 size={17} className="text-primary-300" aria-label="Đang chọn" />}
                    </div>
                    <p className="text-sm font-semibold text-white mt-4">{mode.title}</p>
                    <p className="text-xs text-dark-400 leading-5 mt-1">{mode.description}</p>
                  </button>
                );
              })}
            </div>
            <div className="grid gap-3 md:grid-cols-3 mt-4">
              <Toggle label="Tạo video nếu thiếu" detail="Dùng Gemini/Veo và lưu Drive." checked={config.createVideoIfMissing} onChange={value => update('createVideoIfMissing', value)} />
              <Toggle label="Quality Gate" detail={`Rule score ≥ ${config.qualityThreshold}.`} checked={config.qualityGateEnabled} onChange={value => update('qualityGateEnabled', value)} />
              <Toggle label="AI Quality Gate" detail={`AI score ≥ ${config.aiQualityThreshold}.`} checked={config.aiQualityGateEnabled} onChange={value => update('aiQualityGateEnabled', value)} />
            </div>
          </section>

          <section className="card">
            <SectionTitle icon={<Clock3 size={17} />} eyebrow="Lịch đăng" title="Khi nào WangHie được phép chạy?" detail="Giới hạn khung giờ và tần suất để nội dung không đăng dồn." />
            <div className="grid gap-4 md:grid-cols-3 mt-5">
              <Field id="schedule-start" label="Bắt đầu" value={config.scheduleStart} onChange={value => update('scheduleStart', value)} type="time" />
              <Field id="schedule-end" label="Kết thúc" value={config.scheduleEnd} onChange={value => update('scheduleEnd', value)} type="time" />
              <Field id="timezone" label="Múi giờ" value={config.timezone} onChange={value => update('timezone', value)} />
            </div>
            <div className="grid gap-3 md:grid-cols-2 mt-4">
              <Toggle label="Smart Schedule" detail="Ưu tiên giờ có engagement cao theo dữ liệu Page." checked={config.smartScheduleEnabled} onChange={value => update('smartScheduleEnabled', value)} />
              <Toggle label="Bỏ qua cuối tuần" detail="Không tạo hoặc đăng bài thứ 7 và chủ nhật." checked={config.skipWeekends} onChange={value => update('skipWeekends', value)} />
            </div>
            <div className="soft-panel mt-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-white">Optimal slots</p>
                  <p className="text-xs text-dark-500 mt-1">Tính từ engagement Facebook gần nhất.</p>
                </div>
                <button type="button" className="btn-secondary text-xs" onClick={analyzeSlots} disabled={analyzing}>
                  {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Activity size={14} />}
                  Phân tích lại
                </button>
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {topSlots.length ? topSlots.map(slot => <span className="badge bg-primary-900/40 text-primary-200" key={`${slot.weekday}-${slot.hour}`}>T{slot.weekday} · {String(slot.hour).padStart(2, '0')}:00 · {slot.score}</span>) : <span className="text-xs text-dark-500">Chưa có dữ liệu. Hãy phân tích sau khi Page có bài đăng.</span>}
              </div>
            </div>
          </section>

          <details className="card group">
            <summary className="list-none cursor-pointer flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 rounded-lg">
              <SectionTitle icon={<Settings2 size={17} />} eyebrow="Tuỳ chọn nâng cao" title="Tinh chỉnh khi bạn cần" detail="Các tính năng A/B, remix, quota, Sheet và thông báo nằm ở đây." />
              <ChevronDown size={18} className="text-dark-500 transition-transform group-open:rotate-180 shrink-0" aria-hidden="true" />
            </summary>
            <div className="space-y-6 mt-6 pt-6 border-t border-dark-800">
              <fieldset>
                <legend className="text-sm font-semibold text-white">Giới hạn và điều kiện</legend>
                <div className="grid gap-4 md:grid-cols-3 mt-4">
                  <Field id="max-rows" label="Dòng mỗi lần chạy" value={config.maxRowsPerRun} onChange={value => update('maxRowsPerRun', value)} type="number" min="1" max="10" />
                  <Field id="max-videos" label="Video tối đa / ngày" value={config.maxVideosPerDay} onChange={value => update('maxVideosPerDay', value)} type="number" min="1" max="100" />
                  <Field id="max-posts" label="Bài tối đa / ngày" value={config.maxPostsPerDay} onChange={value => update('maxPostsPerDay', value)} type="number" min="1" max="100" />
                  <Field id="min-gap" label="Khoảng cách (phút)" value={config.minGapMinutes} onChange={value => update('minGapMinutes', value)} type="number" min="0" max="1440" />
                  <Field id="rule-threshold" label="Rule score tối thiểu" value={config.qualityThreshold} onChange={value => update('qualityThreshold', value)} type="number" min="0" max="100" />
                  <Field id="ai-threshold" label="AI score tối thiểu" value={config.aiQualityThreshold} onChange={value => update('aiQualityThreshold', value)} type="number" min="0" max="100" />
                  <Field id="required-tag" label="Tag bắt buộc" value={config.requiredTag} onChange={value => update('requiredTag', value)} placeholder="#wanghie" />
                  <Field id="allowed-statuses" label="Trạng thái được đọc" value={statusText} onChange={value => update('onlyStatuses', value)} placeholder="pending, approved" />
                  <div>
                    <label className="field-label" htmlFor="fallback-mode">Khi gặp lỗi</label>
                    <select id="fallback-mode" className="select-field mt-2 w-full" value={config.fallbackMode} onChange={event => update('fallbackMode', event.target.value)}>
                      <option value="pause">Tạm dừng để kiểm tra</option>
                      <option value="skip">Bỏ qua dòng lỗi</option>
                    </select>
                  </div>
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-white">Smart Schedule nâng cao</legend>
                <div className="grid gap-4 md:grid-cols-3 mt-4">
                  <div>
                    <label className="field-label" htmlFor="schedule-strategy">Chiến lược</label>
                    <select id="schedule-strategy" className="select-field mt-2 w-full" value={config.scheduleStrategy} onChange={event => update('scheduleStrategy', event.target.value)}>
                      <option value="fixed">Khung giờ cố định</option>
                      <option value="smart">Smart slot + fallback</option>
                    </select>
                  </div>
                  <Field id="smart-window" label="Cửa sổ Smart (phút)" value={config.smartWindowMinutes} onChange={value => update('smartWindowMinutes', value)} type="number" min="15" max="240" />
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-white">Video, A/B và caption</legend>
                <div className="grid gap-4 md:grid-cols-3 mt-4">
                  <Field id="visual-style" label="Visual style" value={config.visualStyle} onChange={value => update('visualStyle', value)} />
                  <Field id="brand-name" label="Brand name" value={config.brandName} onChange={value => update('brandName', value)} />
                  <Field id="brand-colors" label="Brand colors" value={config.brandColors} onChange={value => update('brandColors', value)} placeholder="#2563EB, #0F172A" />
                  <div>
                    <label className="field-label" htmlFor="aspect-ratio">Tỷ lệ video</label>
                    <select id="aspect-ratio" className="select-field mt-2 w-full" value={config.aspectRatio} onChange={event => update('aspectRatio', event.target.value)}>
                      <option value="9:16">9:16 · Reels / mobile</option>
                      <option value="16:9">16:9 · landscape</option>
                      <option value="1:1">1:1 · square</option>
                    </select>
                  </div>
                  <Field id="variant-count" label="Số variant" value={config.variantCount} onChange={value => update('variantCount', value)} type="number" min="1" max="3" />
                  <Field id="remix-count" label="Số caption remix" value={config.remixCount} onChange={value => update('remixCount', value)} type="number" min="2" max="3" />
                  <Field id="duration" label="Thời lượng (giây)" value={config.duration} onChange={value => update('duration', value)} type="number" min="5" max="8" />
                </div>
                <div className="mt-4">
                  <label className="field-label" htmlFor="variant-styles">Variant styles · mỗi dòng: style | ratio | prompt</label>
                  <textarea id="variant-styles" className="textarea-field mt-2 w-full min-h-24" value={variantText} onChange={event => setVariantText(event.target.value)} placeholder={'clean product reel | 9:16 | Hook nhanh\neditorial story | 16:9 | Nhịp kể chuyện'} />
                </div>
                <div className="grid gap-4 md:grid-cols-2 mt-4">
                  <Toggle label="Content Remix" detail="Tạo 2–3 caption từ một nội dung." checked={config.remixEnabled} onChange={value => update('remixEnabled', value)} />
                  <div>
                    <label className="field-label" htmlFor="remix-mode">Cách chọn caption</label>
                    <select id="remix-mode" className="select-field mt-2 w-full" value={config.remixMode} onChange={event => update('remixMode', event.target.value)}>
                      <option value="approve_first">Duyệt trước</option>
                      <option value="best_score">Bản rule score cao nhất</option>
                    </select>
                  </div>
                </div>
                <div className="mt-4">
                  <label className="field-label" htmlFor="prompt-template">Prompt template</label>
                  <textarea id="prompt-template" className="textarea-field mt-2 w-full min-h-24" value={config.promptTemplate} onChange={event => update('promptTemplate', event.target.value)} placeholder="Tạo video Reels hiện đại, hook mạnh trong 3 giây đầu..." />
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-white">Thông báo</legend>
                <div className="grid gap-4 md:grid-cols-3 mt-4">
                  <div>
                    <label className="field-label" htmlFor="notify-provider">Kênh</label>
                    <select id="notify-provider" className="select-field mt-2 w-full" value={notification.provider} onChange={event => setNotification(current => ({ ...current, provider: event.target.value }))}>
                      <option value="webhook">Generic webhook</option>
                      <option value="discord">Discord</option>
                      <option value="telegram">Telegram</option>
                    </select>
                  </div>
                  <Field id="notify-url" label="Webhook URL" value={notification.url} onChange={value => setNotification(current => ({ ...current, url: value }))} placeholder="https://..." />
                  <Field id="telegram-chat" label="Telegram chat ID" value={notification.chatId} onChange={value => setNotification(current => ({ ...current, chatId: value }))} placeholder="Chỉ dùng cho Telegram" />
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button type="button" className="btn-secondary" onClick={saveNotification}><Bell size={15} /> Lưu kênh</button>
                  <button type="button" className="btn-secondary" onClick={() => 'Notification' in window && Notification.requestPermission()}><Bell size={15} /> Bật thông báo trình duyệt</button>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">{(data?.notifications || []).map(channel => <span className="badge bg-emerald-900/40 text-emerald-300" key={channel.provider}>{channel.provider} · đang bật</span>)}</div>
              </fieldset>

              <div className="soft-panel">
                <div className="flex items-center gap-3"><FileCheck2 size={17} className="text-primary-300" /><div><p className="text-sm font-semibold text-white">Quy ước Google Sheet</p><p className="text-xs text-dark-500 mt-1">WangHie chỉ xử lý các dòng đúng cấu trúc.</p></div></div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 mt-4 text-xs text-dark-400">
                  <p><strong className="text-dark-200">D</strong> · Content</p><p><strong className="text-dark-200">E</strong> · Status</p><p><strong className="text-dark-200">F</strong> · Link</p><p><strong className="text-dark-200">G</strong> · Video</p><p><strong className="text-dark-200">H</strong> · Note</p>
                </div>
              </div>
            </div>
          </details>

          <section className="card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3"><div className="brand-mark shrink-0"><Database size={17} /></div><div><h2 className="text-sm font-semibold text-white">Sẵn sàng lưu cấu hình?</h2><p className="text-xs text-dark-500 mt-1">Mọi run đều có quality gate, quota, retry và chống đăng trùng.</p></div></div>
            <div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={load} disabled={loading}><RefreshCw size={15} /> Làm mới</button><button type="button" className="btn-primary" onClick={() => save(config.enabled)} disabled={saving}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Lưu cấu hình</button></div>
          </section>
        </main>

        <aside className="space-y-5 xl:sticky xl:top-5">
          <section className="card">
            <div className="flex items-start justify-between gap-3"><div><p className="eyebrow">Live status</p><h2 className="text-lg font-semibold text-white mt-1">Tình hình hôm nay</h2></div><span className={`h-9 w-9 rounded-xl flex items-center justify-center ${config.enabled ? 'bg-emerald-500/10 text-emerald-300' : 'bg-dark-800 text-dark-400'}`}><Activity size={17} /></span></div>
            <div className="grid grid-cols-2 gap-3 mt-5"><Metric label="Video hôm nay" value={usage.videosToday || 0} cap={config.maxVideosPerDay} /><Metric label="Bài đã đăng" value={usage.publishedToday || 0} cap={config.maxPostsPerDay} /><Metric label="Video tháng này" value={usage.videosThisMonth || 0} /><Metric label="Jobs đang theo dõi" value={data?.jobs?.length || 0} /></div>
            <div className={`mt-4 rounded-xl border p-4 ${config.enabled ? 'border-emerald-700/40 bg-emerald-500/[0.06]' : 'border-dark-700 bg-dark-900/60'}`}>
              <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-white">{config.enabled ? 'Đang hoạt động' : 'Đang tạm dừng'}</p><span className="text-xs text-dark-500">{config.mode === 'fully_automatic' ? 'Tự động' : 'Có duyệt'}</span></div>
              <p className="text-xs text-dark-400 mt-1">{data?.campaign?.lastRunAt ? `Lần chạy cuối: ${data.campaign.lastRunAt}` : 'Chưa có lần chạy nào.'}</p>
            </div>
            {activeRun && <div className="mt-4"><div className="flex items-center justify-between text-xs"><span className="text-dark-400">Run hiện tại</span><span className="text-primary-300">{runProgress}%</span></div><div className="h-2 rounded-full bg-dark-800 overflow-hidden mt-2"><div className="h-full bg-primary-500 transition-all" style={{ width: `${runProgress}%` }} /></div></div>}
          </section>

          <section className="card">
            <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Shortcuts</p><h2 className="text-lg font-semibold text-white mt-1">Đi nhanh đến</h2></div><Zap size={17} className="text-primary-300" /></div>
            <div className="space-y-2 mt-4"><QuickLink href="/automation/analytics" icon={<BarChart3 size={16} />} title="Campaign Analytics" detail="Xem ROI và variant thắng" /><QuickLink href="/automation/templates" icon={<Save size={16} />} title="Campaign Templates" detail="Dùng lại cấu hình đã lưu" /><QuickLink href="/connections" icon={<Settings2 size={16} />} title="Kết nối dịch vụ" detail="Facebook, Sheet, Drive, AI" /></div>
          </section>
        </aside>
      </div>

      <section className="card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4"><div><p className="eyebrow">Live pipeline</p><h2 className="text-lg font-semibold text-white mt-1">Tiến trình xử lý</h2><p className="text-xs text-dark-500 mt-1">Tự cập nhật mỗi 10 giây khi Auto đang hoạt động.</p></div><span className="badge">{data?.jobs?.length || 0} jobs</span></div>
        {data?.jobs?.length ? <div className="space-y-2">{data.jobs.map(job => <details className="soft-panel group" key={job.id}><summary className="list-none cursor-pointer flex flex-wrap items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 rounded-lg"><div><p className="text-sm text-white">Dòng {job.row_index} {job.variant_id ? `· ${job.variant_id}` : ''}</p><p className="text-xs text-dark-500 mt-1">{job.last_error || (job.operation_name ? 'Đang chờ Veo hoàn tất' : 'Mở để xem chi tiết')}</p></div><span className={`badge ${job.status === 'published' ? 'bg-emerald-900/40 text-emerald-300' : job.status === 'failed' ? 'bg-red-900/40 text-red-300' : 'bg-primary-900/40 text-primary-300'}`}>{job.status}</span></summary><Pipeline job={job} /></details>)}</div> : <div className="empty-state">Chưa có automation job. Hãy hoàn tất kết nối rồi kích hoạt.</div>}
      </section>
    </div>
  );
}

function SectionTitle({ icon, eyebrow, title, detail }) {
  return <div className="flex items-start gap-3"><div className="h-9 w-9 rounded-xl border border-dark-700 bg-dark-950 flex items-center justify-center text-primary-300 shrink-0">{icon}</div><div><p className="eyebrow">{eyebrow}</p><h2 className="text-lg font-semibold text-white mt-1">{title}</h2>{detail && <p className="text-xs text-dark-500 leading-5 mt-1 max-w-xl">{detail}</p>}</div></div>;
}

function StatusPill({ active }) {
  return <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${active ? 'border-emerald-700/50 bg-emerald-500/10 text-emerald-300' : 'border-dark-700 bg-dark-800 text-dark-400'}`}><span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-300' : 'bg-dark-500'}`} aria-hidden="true" />{active ? 'Đang hoạt động' : 'Đang tạm dừng'}</span>;
}

function ConnectionCard({ icon, label, ready }) {
  return <div className="card p-4"><div className="flex items-center justify-between gap-3"><span className="h-8 w-8 rounded-lg bg-dark-800 flex items-center justify-center text-dark-300">{icon}</span>{ready ? <CheckCircle2 className="text-emerald-300" size={17} aria-label="Sẵn sàng" /> : <CircleAlert className="text-amber-300" size={17} aria-label="Cần cấu hình" />}</div><p className="text-sm text-dark-200 mt-3">{label}</p><p className={`text-xs mt-1 ${ready ? 'text-emerald-300' : 'text-amber-300'}`}>{ready ? 'Sẵn sàng' : 'Cần cấu hình'}</p></div>;
}

function Toggle({ label, detail, checked, onChange }) {
  return <label className="soft-panel flex items-center justify-between gap-3 cursor-pointer min-h-[62px] hover:border-dark-600 transition"><span><span className="block text-sm text-dark-100">{label}</span><span className="block text-xs text-dark-500 leading-5 mt-1">{detail}</span></span><input type="checkbox" checked={Boolean(checked)} onChange={event => onChange(event.target.checked)} aria-label={label} /></label>;
}

function Field({ id, label, value, onChange, type = 'text', min, max, placeholder }) {
  const fieldId = id || `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return <div><label className="field-label" htmlFor={fieldId}>{label}</label><input id={fieldId} className="input-field mt-2 w-full" type={type} min={min} max={max} value={value ?? ''} onChange={event => onChange(event.target.value)} placeholder={placeholder} /></div>;
}

function Metric({ label, value, cap }) {
  return <div className="soft-panel"><p className="text-xs text-dark-500">{label}</p><p className="text-xl text-white font-semibold mt-1">{value}{cap ? <span className="text-xs text-dark-500 font-normal"> / {cap}</span> : null}</p></div>;
}

function QuickLink({ href, icon, title, detail }) {
  return <Link href={href} className="soft-panel flex items-center gap-3 hover:border-primary-700/60 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"><span className="h-8 w-8 rounded-lg bg-primary-500/10 text-primary-300 flex items-center justify-center shrink-0">{icon}</span><span className="min-w-0"><strong className="block text-sm text-dark-100">{title}</strong><small className="block text-xs text-dark-500 mt-0.5">{detail}</small></span><ExternalLink size={14} className="ml-auto text-dark-600 shrink-0" /></Link>;
}

function Pipeline({ job }) {
  const steps = ['sheet_read', 'quality_gate', 'video_generation', 'drive_upload', 'facebook_publish'];
  const eventSteps = new Set((job.events || []).map(event => event.step));
  const progress = job.status === 'published' ? 100 : Math.min(95, Math.round(eventSteps.size / steps.length * 100));
  return <div className="mt-4 pt-4 border-t border-dark-700"><div className="flex items-center justify-between text-xs text-dark-500"><span>Vòng đời bài viết</span><span>{progress}%</span></div><div className="h-2 rounded-full bg-dark-800 overflow-hidden mt-2"><div className="h-full bg-primary-500 transition-all" style={{ width: `${progress}%` }} /></div><div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-4">{steps.map(step => <div key={step} className={`text-[11px] rounded-lg border p-2 ${eventSteps.has(step) ? 'border-emerald-700/50 text-emerald-300 bg-emerald-500/[0.06]' : 'border-dark-800 text-dark-500'}`}>{step.replaceAll('_', ' ')}</div>)}</div><div className="mt-4 space-y-2">{job.events?.length ? job.events.map(event => <div className="flex gap-3 text-xs" key={event.id}><span className="text-dark-600 shrink-0">{new Date(event.created_at).toLocaleTimeString('vi-VN')}</span><span className={event.status === 'failed' ? 'text-red-300' : event.status === 'success' ? 'text-emerald-300' : 'text-dark-300'}>{event.message}</span></div>) : <p className="text-xs text-dark-500">Chưa có event.</p>}</div></div>;
}
