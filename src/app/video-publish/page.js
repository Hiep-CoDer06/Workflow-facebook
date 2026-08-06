'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Film, Loader2, Send, Settings2 } from 'lucide-react';

export default function VideoPublishPage() {
  const [files, setFiles] = useState([]);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState('');
  const [driveFileId, setDriveFileId] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [resolution, setResolution] = useState('1080p');
  const [bitrate, setBitrate] = useState('5 Mbps');
  const [quality, setQuality] = useState('high');
  const [watermark, setWatermark] = useState(true);
  const [thumbnailText, setThumbnailText] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setFileLoading(true);
      try {
        const response = await fetch('/api/drive');
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể tải media từ Google Drive.');
        if (!cancelled) setFiles(Array.isArray(data) ? data : []);
      } catch (error) {
        if (!cancelled) setFileError(error.message);
      } finally {
        if (!cancelled) setFileLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const selectedFile = useMemo(() => files.find(file => file.id === driveFileId), [files, driveFileId]);
  const content = [caption.trim(), hashtags.trim()].filter(Boolean).join('\n\n');
  const timezone = typeof Intl === 'undefined' ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const createPost = async mode => {
    if (!driveFileId) return setMessage('Hãy chọn video hoặc ảnh từ Google Drive.');
    if (!caption.trim()) return setMessage('Hãy nhập caption trước khi xuất bản.');
    if (mode === 'schedule' && !scheduledAt) return setMessage('Hãy chọn thời gian đăng.');
    setBusy(mode);
    setMessage('');
    try {
      const scheduledIso = scheduledAt ? new Date(scheduledAt).toISOString() : null;
      if (scheduledIso && new Date(scheduledIso).getTime() <= Date.now()) throw new Error('Thời gian đăng phải nằm trong tương lai.');
      const postResponse = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: thumbnailText || selectedFile?.name || 'Video WangHie', content, drive_file_id: driveFileId, media_type: selectedFile?.isVideo ? 'video' : 'photo', status: mode === 'schedule' ? 'scheduled' : 'draft', approval_status: 'approved', scheduled_at: scheduledIso, scheduled_timezone: timezone }),
      });
      const post = await postResponse.json();
      if (!postResponse.ok) throw new Error(post.error || 'Không thể tạo bài đăng.');
      if (mode === 'publish') {
        const publishResponse = await fetch('/api/facebook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postId: post.id, source: 'video_publish_center' }) });
        const published = await publishResponse.json();
        if (!publishResponse.ok) throw new Error(published.error || 'Không thể đăng Facebook.');
        setResult({ mode, post, published });
        setMessage('Đã đăng thành công lên Facebook.');
      } else {
        setResult({ mode, post });
        setMessage('Đã đưa video vào lịch đăng Facebook. Scheduler sẽ xử lý đúng thời gian.');
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="max-w-7xl animate-fadeIn space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4"><div><p className="eyebrow">Export / publish center</p><h1 className="page-title mt-2">Xuất bản & tự động hóa</h1><p className="page-subtitle mt-2 max-w-2xl">Chọn media từ Drive, cấu hình profile xuất, tạo thumbnail text, viết caption và đăng hoặc lên lịch Facebook.</p></div><Link href="/video-studio" className="btn-secondary"><Film size={15} /> Video Studio</Link></header>
      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr] items-start"><section className="space-y-5"><section className="card"><div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Media source</p><h2 className="text-lg font-semibold text-white mt-1">Chọn video hoặc ảnh từ Drive</h2></div><button type="button" className="btn-secondary text-xs" onClick={() => window.location.reload()} disabled={fileLoading}>{fileLoading ? <Loader2 size={14} className="animate-spin" /> : 'Làm mới'}</button></div>{fileError && <div className="notice mt-4">{fileError}</div>}{!fileError && !fileLoading && !files.length && <p className="text-sm text-dark-500 mt-5">Chưa có media trong Drive folder.</p>}<div className="grid gap-2 mt-4">{files.map(file => <button type="button" key={file.id} onClick={() => setDriveFileId(file.id)} className={`soft-panel text-left flex items-center gap-3 ${driveFileId === file.id ? 'border-primary-500 bg-primary-500/10' : ''}`}><span className="h-12 w-12 rounded-lg bg-dark-900 flex items-center justify-center text-primary-300">{file.isVideo ? '▶' : '▧'}</span><span className="min-w-0 flex-1"><strong className="block text-sm text-white truncate">{file.name}</strong><small className="text-xs text-dark-500">{file.isVideo ? 'Video' : 'Ảnh'} · {file.size ? `${Math.round(Number(file.size) / 1024 / 1024)} MB` : 'Drive'}</small></span>{driveFileId === file.id && <CheckCircle2 size={17} className="text-emerald-300" />}</button>)}</div></section><section className="card"><div className="flex items-center gap-3"><div className="brand-mark"><Send size={17} /></div><div><p className="eyebrow">Facebook copy</p><h2 className="text-lg font-semibold text-white mt-1">Caption & lịch đăng</h2></div></div><label className="field-label block mt-5" htmlFor="publish-caption">Caption</label><textarea id="publish-caption" className="textarea-field w-full mt-2 min-h-36" value={caption} onChange={event => setCaption(event.target.value)} placeholder="Viết caption Facebook..." /><label className="field-label block mt-4" htmlFor="publish-hashtags">Hashtag</label><input id="publish-hashtags" className="input-field w-full mt-2" value={hashtags} onChange={event => setHashtags(event.target.value)} placeholder="#WangHie #contentcreator" /><div className="grid gap-3 sm:grid-cols-2 mt-4"><label className="block"><span className="field-label">Lên lịch lúc · {timezone}</span><input className="input-field w-full mt-2" type="datetime-local" value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} /></label><label className="block"><span className="field-label">Thumbnail text</span><input className="input-field w-full mt-2" value={thumbnailText} onChange={event => setThumbnailText(event.target.value)} placeholder="Hook trên thumbnail" /></label></div></section></section><aside className="space-y-5"><section className="card"><div className="flex items-center gap-3"><div className="brand-mark"><Settings2 size={17} /></div><div><p className="eyebrow">Export profile</p><h2 className="text-lg font-semibold text-white mt-1">Chất lượng & brand</h2></div></div><div className="space-y-4 mt-5"><label className="block"><span className="field-label">Độ phân giải</span><select className="select-field w-full mt-2" value={resolution} onChange={event => setResolution(event.target.value)}><option>720p</option><option>1080p</option><option>4K</option></select></label><label className="block"><span className="field-label">Bitrate</span><select className="select-field w-full mt-2" value={bitrate} onChange={event => setBitrate(event.target.value)}><option>2.5 Mbps</option><option>5 Mbps</option><option>10 Mbps</option><option>20 Mbps</option></select></label><label className="block"><span className="field-label">Chất lượng</span><select className="select-field w-full mt-2" value={quality} onChange={event => setQuality(event.target.value)}><option value="standard">Standard</option><option value="high">High</option><option value="max">Maximum</option></select></label><label className="soft-panel flex items-center justify-between gap-3 cursor-pointer"><span className="text-sm text-dark-200">Watermark theo gói</span><input type="checkbox" checked={watermark} onChange={event => setWatermark(event.target.checked)} /></label></div><p className="text-[11px] text-dark-500 leading-5 mt-4">Profile đã sẵn sàng cho render worker. Preview trình duyệt hiện vẫn xuất WebM; MP4/4K cần worker FFmpeg để xử lý ổn định.</p></section><section className="card"><p className="eyebrow">Actions</p><div className="grid gap-2 mt-4"><button type="button" className="btn-primary w-full" onClick={() => createPost('publish')} disabled={Boolean(busy)}>{busy === 'publish' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Đăng ngay Facebook</button><button type="button" className="btn-secondary w-full" onClick={() => createPost('schedule')} disabled={Boolean(busy)}>{busy === 'schedule' ? <Loader2 size={15} className="animate-spin" /> : <CalendarClock size={15} />} Lên lịch đăng</button></div></section></aside></div>
      {message && <div className="notice" role="status" aria-live="polite">{message}</div>}{result && <div className="card border-emerald-800/30"><p className="eyebrow text-emerald-300">Publish status</p><p className="text-sm text-white mt-2">Post #{result.post.id} · {result.mode === 'publish' ? 'Published' : 'Scheduled'} · Profile {resolution} / {bitrate} / {quality} · Watermark {watermark ? 'on' : 'off'}</p>{result.published?.post_link && <a href={result.published.post_link} target="_blank" rel="noreferrer" className="text-xs text-primary-300 mt-2 inline-block">Mở bài Facebook →</a>}</div>}
    </div>
  );
}
