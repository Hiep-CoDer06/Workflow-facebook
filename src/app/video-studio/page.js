'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  Loader2,
  Maximize2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Save,
  Type,
  Upload,
  Wand2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import VideoIntakePanel from '@/components/VideoIntakePanel';
import VideoProcessingStatus from '@/components/VideoProcessingStatus';

const RATIOS = {
  '9:16': { label: '9:16 · Reels', css: '9 / 16', width: 720, height: 1280 },
  '1:1': { label: '1:1 · Vuông', css: '1 / 1', width: 720, height: 720 },
  '16:9': { label: '16:9 · Ngang', css: '16 / 9', width: 1280, height: 720 },
};

const FILTERS = {
  none: { label: 'Gốc', css: 'none', canvas: 'none' },
  clean: { label: 'Clean', css: 'contrast(1.04) saturate(1.08)', canvas: 'contrast(104%) saturate(108%)' },
  warm: { label: 'Warm', css: 'sepia(.16) saturate(1.15) contrast(1.04)', canvas: 'sepia(16%) saturate(115%) contrast(104%)' },
  mono: { label: 'Mono', css: 'grayscale(1) contrast(1.08)', canvas: 'grayscale(100%) contrast(108%)' },
  cinema: { label: 'Cinema', css: 'contrast(1.12) saturate(.82) brightness(.94)', canvas: 'contrast(112%) saturate(82%) brightness(94%)' },
};

export default function VideoStudioPage() {
  const searchParams = useSearchParams();
  const fileId = searchParams.get('fileId');
  const initialProjectId = searchParams.get('projectId');
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const previousUrl = useRef('');
  const [source, setSource] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ratio, setRatio] = useState('9:16');
  const [fit, setFit] = useState('cover');
  const [filter, setFilter] = useState('none');
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [overlayText, setOverlayText] = useState('');
  const [overlayPosition, setOverlayPosition] = useState('bottom');
  const [overlayColor, setOverlayColor] = useState('#ffffff');
  const [watermark, setWatermark] = useState(true);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState('');
  const [message, setMessage] = useState('');
  const [projectId, setProjectId] = useState(initialProjectId || '');
  const [projectName, setProjectName] = useState('Video project mới');
  const [projects, setProjects] = useState([]);
  const [savingProject, setSavingProject] = useState(false);
  const [briefTopic, setBriefTopic] = useState('');
  const [brief, setBrief] = useState(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [autoEditTranscript, setAutoEditTranscript] = useState('');
  const [autoEditInstructions, setAutoEditInstructions] = useState('');
  const [autoEditTargetCount, setAutoEditTargetCount] = useState(5);
  const [autoEditTargetDuration, setAutoEditTargetDuration] = useState(45);
  const [autoEditPlan, setAutoEditPlan] = useState(null);
  const [autoEditLoading, setAutoEditLoading] = useState(false);

  const editSettings = () => ({
    ratio, fit, filter, speed, volume, muted, overlayText, overlayPosition, overlayColor, watermark, trimStart, trimEnd,
  });

  const loadProjectList = async () => {
    const response = await fetch('/api/video/projects');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Không thể tải project video.');
    setProjects(result.projects || []);
  };

  const openProject = async id => {
    if (!id) {
      setProjectId('');
      setProjectName('Video project mới');
      setBrief(null);
      return;
    }
    try {
      const response = await fetch(`/api/video/projects?id=${encodeURIComponent(id)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể mở project video.');
      setProjectId(String(result.id));
      setProjectName(result.name || 'Video project');
      const settings = result.settings || {};
      if (settings.ratio) setRatio(settings.ratio);
      if (settings.fit) setFit(settings.fit);
      if (settings.filter) setFilter(settings.filter);
      if (settings.speed) setSpeed(Number(settings.speed));
      if (settings.volume !== undefined) setVolume(Number(settings.volume));
      setMuted(Boolean(settings.muted));
      setOverlayText(settings.overlayText || '');
      setOverlayPosition(settings.overlayPosition || 'bottom');
      setOverlayColor(settings.overlayColor || '#ffffff');
      setWatermark(settings.watermark !== false);
      setBrief(result.brief && Object.keys(result.brief).length ? result.brief : null);
      setAutoEditPlan(result.brief?.autoEdit || null);
      setMessage(`Đã mở project “${result.name}”. Hãy chọn lại video nếu nguồn là file local.`);
    } catch (error) {
      setMessage(error.message);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const loadProjects = async () => {
      try {
        const response = await fetch('/api/video/projects');
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Không thể tải project video.');
        if (cancelled) return;
        setProjects(result.projects || []);
        if (initialProjectId) {
          const projectResponse = await fetch(`/api/video/projects?id=${encodeURIComponent(initialProjectId)}`);
          const projectResult = await projectResponse.json();
          if (!projectResponse.ok) throw new Error(projectResult.error || 'Không thể mở project video.');
          if (cancelled) return;
          setProjectId(String(projectResult.id));
          setProjectName(projectResult.name || 'Video project');
          const settings = projectResult.settings || {};
          if (settings.ratio) setRatio(settings.ratio);
          if (settings.fit) setFit(settings.fit);
          if (settings.filter) setFilter(settings.filter);
          if (settings.speed) setSpeed(Number(settings.speed));
          if (settings.volume !== undefined) setVolume(Number(settings.volume));
          setMuted(Boolean(settings.muted));
          setOverlayText(settings.overlayText || '');
          setOverlayPosition(settings.overlayPosition || 'bottom');
          setOverlayColor(settings.overlayColor || '#ffffff');
          setWatermark(settings.watermark !== false);
          setBrief(projectResult.brief && Object.keys(projectResult.brief).length ? projectResult.brief : null);
          setAutoEditPlan(projectResult.brief?.autoEdit || null);
        }
      } catch (error) {
        if (!cancelled) setMessage(error.message);
      }
    };
    loadProjects();
    return () => { cancelled = true; };
  }, [initialProjectId]);

  const saveProject = async () => {
    setSavingProject(true);
    try {
      const payload = {
        name: projectName.trim() || 'Video project mới',
        sourceFileId: fileId || null,
        sourceFileName: source?.name || null,
        sourceMimeType: source?.type || null,
        settings: editSettings(),
        brief: { ...(brief || {}), autoEdit: autoEditPlan || null },
      };
      const response = await fetch('/api/video/projects', {
        method: projectId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectId ? { ...payload, id: projectId } : payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể lưu project.');
      setProjectId(String(result.id));
      setProjectName(result.name);
      await loadProjectList();
      setMessage('Đã lưu project và cấu hình chỉnh sửa theo workspace.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSavingProject(false);
    }
  };

  const generateBrief = async () => {
    if (briefTopic.trim().length < 10) {
      setMessage('Hãy nhập chủ đề video dài hơn 10 ký tự.');
      return;
    }
    setBriefLoading(true);
    try {
      const response = await fetch('/api/ai/video-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: briefTopic, duration: Math.round(Math.max(15, Math.min(180, trimEnd - trimStart || 45))), aspectRatio: ratio }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể tạo AI brief.');
      setBrief(result.brief);
      setOverlayText(result.brief.hook || '');
      setMessage('AI đã tạo hook, kịch bản, cảnh quay và kế hoạch edit. Hãy kiểm tra trước khi xuất.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBriefLoading(false);
    }
  };

  const generateAutoEditPlan = async () => {
    if (autoEditTranscript.trim().length < 30) {
      setMessage('Hãy dán transcript có timestamp, hoặc ít nhất lời thoại dài hơn 30 ký tự.');
      return;
    }
    setAutoEditLoading(true);
    try {
      const response = await fetch('/api/ai/video-edit-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: autoEditTranscript, instructions: autoEditInstructions, sourceDuration: duration, targetDuration: autoEditTargetDuration, targetCount: autoEditTargetCount, aspectRatio: ratio }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể tạo Auto Edit Plan.');
      setAutoEditPlan(result.plan);
      const firstHighlight = result.plan?.highlights?.[0];
      if (firstHighlight) {
        setTrimStart(firstHighlight.start);
        setTrimEnd(Math.min(duration || firstHighlight.end, firstHighlight.end));
        setCurrentTime(firstHighlight.start);
        if (videoRef.current) videoRef.current.currentTime = firstHighlight.start;
        setOverlayText(firstHighlight.hook || '');
      }
      setMessage(`AI đã tìm ${result.plan?.highlights?.length || 0} highlight và tạo ${result.plan?.variants?.length || 0} variant. Segment đầu tiên đã áp dụng vào preview.`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setAutoEditLoading(false);
    }
  };

  const applyAutoEditSegment = segment => {
    if (!segment) return;
    setTrimStart(segment.start);
    setTrimEnd(Math.min(duration || segment.end, segment.end));
    setCurrentTime(segment.start);
    setOverlayText(segment.hook || '');
    if (videoRef.current) videoRef.current.currentTime = segment.start;
    setMessage(`Đã áp dụng highlight ${segment.id} vào preview. Hãy kiểm tra rồi lưu project.`);
  };

  const setVideoSource = (file, readyMessage = 'Video đã sẵn sàng để chỉnh sửa.') => {
    if (!file || !String(file.type || '').startsWith('video/')) {
      setMessage('Hãy chọn một file video hợp lệ.');
      return;
    }
    if (previousUrl.current) URL.revokeObjectURL(previousUrl.current);
    const url = URL.createObjectURL(file);
    previousUrl.current = url;
    setSource(file);
    setVideoUrl(url);
    setExportUrl(current => {
      if (current) URL.revokeObjectURL(current);
      return '';
    });
    setMessage(readyMessage);
  };

  useEffect(() => () => {
    if (previousUrl.current) URL.revokeObjectURL(previousUrl.current);
  }, []);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('wanghie_video_template') || 'null');
      if (!stored) return;
      if (['9:16', '16:9', '1:1'].includes(stored.ratio)) setRatio(stored.ratio);
      if (['top', 'center', 'bottom'].includes(stored.captionPosition)) setOverlayPosition(stored.captionPosition);
      if (/^#[0-9a-f]{6}$/i.test(stored.brandColor || stored.captionColor || '')) setOverlayColor(stored.brandColor || stored.captionColor);
      setWatermark(stored.watermark !== false);
      if (stored.brandName) setProjectName(`${stored.brandName} · ${stored.name || 'Video project'}`);
      setMessage(`Đã áp dụng template “${stored.name || 'Video'}”.`);
    } catch {
      localStorage.removeItem('wanghie_video_template');
    }
  }, []);

  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    const loadDriveVideo = async () => {
      setLoadingDrive(true);
      setMessage('Đang tải video từ Google Drive...');
      try {
        const response = await fetch('/api/drive', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileId }),
        });
        const result = await response.json();
        if (!response.ok || result.error) throw new Error(result.error || 'Không thể tải video từ Drive.');
        const binary = atob(result.base64);
        const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
        const file = new File([new Blob([bytes], { type: result.mimeType || 'video/mp4' })], result.fileName || 'wanghie-video.mp4', { type: result.mimeType || 'video/mp4' });
        if (!cancelled) setVideoSource(file);
      } catch (error) {
        if (!cancelled) setMessage(error.message);
      } finally {
        if (!cancelled) setLoadingDrive(false);
      }
    };
    loadDriveVideo();
    return () => { cancelled = true; };
  }, [fileId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = speed;
    video.volume = volume;
    video.muted = muted;
  }, [speed, volume, muted]);

  const onLoadedMetadata = event => {
    const nextDuration = Number(event.currentTarget.duration) || 0;
    setDuration(nextDuration);
    setTrimStart(0);
    setTrimEnd(nextDuration);
  };

  const onTimeUpdate = event => {
    const time = event.currentTarget.currentTime;
    setCurrentTime(time);
    if (trimEnd > 0 && time >= trimEnd) {
      event.currentTarget.pause();
      event.currentTarget.currentTime = trimStart;
      setPlaying(false);
    }
  };

  const togglePlayback = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (video.currentTime < trimStart || video.currentTime >= trimEnd) video.currentTime = trimStart;
      await video.play();
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const updateTrimStart = value => {
    const next = Math.min(Number(value), Math.max(0, trimEnd - 0.1));
    setTrimStart(next);
    if (videoRef.current) videoRef.current.currentTime = next;
  };

  const updateTrimEnd = value => {
    const next = Math.max(Number(value), trimStart + 0.1);
    setTrimEnd(Math.min(next, duration));
  };

  const resetEdits = () => {
    setRatio('9:16');
    setFit('cover');
    setFilter('none');
    setSpeed(1);
    setVolume(1);
    setMuted(false);
    setOverlayText('');
    setOverlayPosition('bottom');
    setOverlayColor('#ffffff');
    setWatermark(true);
    if (videoRef.current) videoRef.current.currentTime = trimStart;
    setMessage('Đã khôi phục thiết lập chỉnh sửa.');
  };

  useEffect(() => {
    const onKeyDown = event => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable) return;
      if (event.code === 'Space' && source) {
        event.preventDefault();
        togglePlayback().catch(() => setMessage('Không thể phát video. Hãy thử lại.'));
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && source) {
        event.preventDefault();
        saveProject();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [source, saveProject]);

  const exportVideo = async () => {
    const video = videoRef.current;
    if (!videoUrl || !video) {
      setMessage('Hãy chọn video trước khi xuất file.');
      return;
    }
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      setMessage('Trình duyệt hiện tại chưa hỗ trợ xuất video trực tiếp. Hãy dùng Chrome hoặc Edge mới nhất.');
      return;
    }
    setExporting(true);
    setMessage('Đang render bản preview trên trình duyệt...');
    const preset = RATIOS[ratio];
    const canvas = document.createElement('canvas');
    canvas.width = preset.width;
    canvas.height = preset.height;
    const context = canvas.getContext('2d');
    const canvasStream = canvas.captureStream(30);
    const sourceStream = video.captureStream?.() || video.mozCaptureStream?.();
    const tracks = [...canvasStream.getVideoTracks(), ...(sourceStream?.getAudioTracks?.() || [])];
    const stream = new MediaStream(tracks);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
    const chunks = [];
    const original = { currentTime: video.currentTime, playbackRate: video.playbackRate, volume: video.volume, muted: video.muted };
    let animationFrame;
    let stopped = false;

    const drawFrame = () => {
      if (stopped) return;
      const sourceWidth = video.videoWidth || 720;
      const sourceHeight = video.videoHeight || 1280;
      const scale = fit === 'contain'
        ? Math.min(canvas.width / sourceWidth, canvas.height / sourceHeight)
        : Math.max(canvas.width / sourceWidth, canvas.height / sourceHeight);
      const drawWidth = sourceWidth * scale;
      const drawHeight = sourceHeight * scale;
      const x = (canvas.width - drawWidth) / 2;
      const y = (canvas.height - drawHeight) / 2;
      context.fillStyle = '#07090d';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.filter = FILTERS[filter].canvas;
      context.drawImage(video, x, y, drawWidth, drawHeight);
      context.filter = 'none';
      if (overlayText.trim()) {
        context.fillStyle = overlayColor;
        context.font = `600 ${Math.max(26, Math.round(canvas.width / 18))}px Arial`;
        context.textAlign = 'center';
        context.shadowColor = 'rgba(0,0,0,.55)';
        context.shadowBlur = 10;
        const textY = overlayPosition === 'top' ? canvas.height * 0.14 : overlayPosition === 'center' ? canvas.height * 0.52 : canvas.height * 0.88;
        context.fillText(overlayText.slice(0, 80), canvas.width / 2, textY, canvas.width * 0.86);
        context.shadowBlur = 0;
      }
      if (watermark) {
        context.fillStyle = 'rgba(255,255,255,.72)';
        context.font = `600 ${Math.max(16, Math.round(canvas.width / 36))}px Arial`;
        context.textAlign = 'right';
        context.fillText('WangHie', canvas.width - 26, canvas.height - 26);
      }
      if (video.currentTime >= trimEnd || video.ended) {
        video.pause();
        recorder.stop();
        return;
      }
      animationFrame = requestAnimationFrame(drawFrame);
    };

    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { stopped = true; setMessage('Không thể render video. Hãy thử file ngắn hơn.'); setExporting(false); };
    recorder.onstop = () => {
      stopped = true;
      cancelAnimationFrame(animationFrame);
      video.currentTime = original.currentTime;
      video.playbackRate = original.playbackRate;
      video.volume = original.volume;
      video.muted = original.muted;
      setPlaying(false);
      const url = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
      setExportUrl(url);
      setExporting(false);
      setMessage('Đã xuất video preview. File tải xuống là WebM.');
    };
    video.currentTime = trimStart;
    video.playbackRate = speed;
    video.volume = volume;
    video.muted = muted;
    await video.play();
    recorder.start(250);
    drawFrame();
  };

  const previewStyle = useMemo(() => ({ aspectRatio: RATIOS[ratio].css, filter: FILTERS[filter].css }), [ratio, filter]);
  const displayTime = value => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

  return (
    <div className="max-w-7xl animate-fadeIn space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link href="/media" className="inline-flex items-center gap-1 text-xs text-primary-300 mb-4"><ArrowLeft size={14} /> Thư viện media</Link>
          <p className="eyebrow">Video studio · Facebook ready</p>
          <h1 className="page-title mt-2">Chỉnh sửa video</h1>
          <p className="page-subtitle">Cắt, căn khung, thêm chữ và xuất một bản preview trước khi đưa vào pipeline.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={resetEdits} disabled={!source}><RotateCcw size={15} /> Đặt lại</button>
          {exportUrl && <a className="btn-primary" href={exportUrl} download={`${source?.name?.replace(/\.[^.]+$/, '') || 'wanghie-video'}-edited.webm`}><Download size={15} /> Tải bản đã sửa</a>}
        </div>
      </header>

      <VideoProcessingStatus briefLoading={briefLoading} autoEditLoading={autoEditLoading} exporting={exporting} />

      <section className="card border-primary-800/30">
        <div className="flex flex-col lg:flex-row lg:items-end gap-4">
          <div className="flex-1">
            <p className="eyebrow">Project workspace</p>
            <label className="field-label mt-2 block" htmlFor="video-project-name">Tên project</label>
            <input id="video-project-name" className="input-field mt-2 w-full" value={projectName} onChange={event => setProjectName(event.target.value)} maxLength={120} placeholder="Ví dụ: Shorts sản phẩm tháng 8" />
          </div>
          <div className="flex flex-wrap gap-2 lg:max-w-md lg:flex-1">
            <select className="select-field flex-1 min-w-[180px]" value={projectId} onChange={event => openProject(event.target.value)} aria-label="Mở project video đã lưu">
              <option value="">Project mới</option>
              {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
            <button type="button" className="btn-primary" onClick={saveProject} disabled={savingProject}>{savingProject ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {savingProject ? 'Đang lưu...' : 'Lưu project'}</button>
          </div>
        </div>
        <p className="text-xs text-dark-500 mt-3">Project chỉ lưu cấu hình và metadata theo workspace; video local vẫn cần chọn lại khi mở trên thiết bị khác. Video trong Drive có thể mở lại bằng fileId.</p>
      </section>

      <section className="card border-violet-800/30">
        <div className="flex items-start gap-3">
          <div className="brand-mark border-violet-700/50 text-violet-300"><Wand2 size={17} /></div>
          <div className="min-w-0 flex-1"><p className="eyebrow text-violet-300">AI Video Brief</p><h2 className="text-lg font-semibold text-white mt-1">Tạo hook, kịch bản và storyboard</h2><p className="text-xs text-dark-400 mt-1">AI hỗ trợ pre-production; bạn vẫn duyệt nội dung trước khi xuất hoặc đăng.</p></div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 mt-4">
          <input className="input-field flex-1" value={briefTopic} onChange={event => setBriefTopic(event.target.value)} placeholder="Ví dụ: Video 45 giây giới thiệu 3 mẹo chăm cây cho người mới" aria-label="Chủ đề AI video brief" />
          <button type="button" className="btn-secondary" onClick={generateBrief} disabled={briefLoading}>{briefLoading ? <><Loader2 size={15} className="animate-spin" /> Đang tạo...</> : <><Sparkles size={15} /> Tạo brief</>}</button>
        </div>
        {brief && <div className="grid gap-3 md:grid-cols-[0.8fr_1.2fr] mt-4">
          <div className="soft-panel"><p className="field-label">Hook</p><p className="text-sm text-white mt-2">{brief.hook || 'Chưa có hook'}</p><p className="field-label mt-4">Caption</p><p className="text-xs text-dark-300 leading-5 mt-2 whitespace-pre-wrap">{brief.caption || 'Chưa có caption'}</p>{brief.hashtags?.length > 0 && <p className="text-xs text-primary-300 mt-3">{brief.hashtags.join(' ')}</p>}</div>
          <div className="soft-panel"><div className="flex items-center justify-between gap-3"><p className="field-label">Storyboard · {brief.scenes?.length || 0} cảnh</p><button type="button" className="btn-secondary text-xs" onClick={() => setOverlayText(brief.hook || '')}>Dùng hook làm caption</button></div><div className="space-y-2 mt-3 max-h-56 overflow-auto">{(brief.scenes || []).map(scene => <div className="rounded-lg border border-dark-800 p-3" key={`${scene.order}-${scene.visual}`}><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-primary-300">Cảnh {scene.order}</span><span className="text-[11px] text-dark-500">{scene.durationSeconds}s</span></div><p className="text-xs text-dark-200 mt-1">{scene.visual}</p>{scene.onScreenText && <p className="text-[11px] text-dark-500 mt-1">Text: {scene.onScreenText}</p>}</div>)}</div></div>
        </div>}
      </section>

      <section className="card border-emerald-800/30">
        <div className="flex items-start gap-3">
          <div className="brand-mark border-emerald-700/50 text-emerald-300"><Sparkles size={17} /></div>
          <div className="min-w-0 flex-1"><p className="eyebrow text-emerald-300">Auto Edit AI</p><h2 className="text-lg font-semibold text-white mt-1">Tìm highlight và tạo nhiều Shorts</h2><p className="text-xs text-dark-400 mt-1">Dán transcript có timestamp như [00:01:12] để AI chọn đoạn chính xác hơn. Không có timestamp, kết quả cần được review trước khi render.</p></div>
        </div>
        <textarea className="textarea-field w-full mt-4 min-h-28" value={autoEditTranscript} onChange={event => setAutoEditTranscript(event.target.value)} placeholder="[00:00:05] Hôm nay tôi chia sẻ 3 cách...\n[00:00:18] Cách đầu tiên là...\n[00:01:02] Đây là lỗi nhiều người thường gặp..." aria-label="Transcript cho Auto Edit AI" />
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr] mt-3">
          <SelectField id="auto-edit-count" label="Số variant" value={String(autoEditTargetCount)} onChange={value => setAutoEditTargetCount(Number(value))} options={[[1, '1 video'], [3, '3 video'], [5, '5 Shorts']]} />
          <SelectField id="auto-edit-duration" label="Thời lượng mỗi video" value={String(autoEditTargetDuration)} onChange={value => setAutoEditTargetDuration(Number(value))} options={[[30, '30 giây'], [45, '45 giây'], [60, '60 giây']]} />
          <label className="block"><span className="field-label">Ưu tiên edit</span><input className="input-field mt-2 w-full" value={autoEditInstructions} onChange={event => setAutoEditInstructions(event.target.value)} placeholder="Ví dụ: giữ giọng chuyên gia, nhịp nhanh, không nhạc" /></label>
        </div>
        <button type="button" className="btn-primary mt-4" onClick={generateAutoEditPlan} disabled={autoEditLoading}>{autoEditLoading ? <><Loader2 size={15} className="animate-spin" /> Đang phân tích...</> : <><Wand2 size={15} /> Chạy Auto Edit AI</>}</button>
        {autoEditPlan && <div className="mt-5 space-y-3">
          <div className="soft-panel"><p className="text-sm text-white">{autoEditPlan.summary || 'AI đã tạo kế hoạch edit.'}</p><div className="flex flex-wrap gap-2 mt-3">{Object.entries(autoEditPlan.operations || {}).filter(([, value]) => value === true).map(([key]) => <span className="badge bg-emerald-900/40 text-emerald-300" key={key}>{key}</span>)}<span className="badge">{autoEditPlan.audioPlan?.loudnessTarget || '-14 LUFS'}</span><span className="badge">Subtitles: {autoEditPlan.subtitlePlan?.enabled ? 'bật' : 'tắt'}</span></div></div>
          <div className="grid gap-3 md:grid-cols-2"><div className="soft-panel"><p className="field-label">Highlights · {autoEditPlan.highlights?.length || 0}</p><div className="space-y-2 mt-3 max-h-64 overflow-auto">{(autoEditPlan.highlights || []).map(segment => <button type="button" className="w-full text-left rounded-lg border border-dark-800 p-3 hover:border-primary-600 transition" key={segment.id} onClick={() => applyAutoEditSegment(segment)}><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-primary-300">{segment.id} · {displayTime(segment.start)} → {displayTime(segment.end)}</span><span className="text-[11px] text-emerald-300">{Math.round(segment.score * 100)}%</span></div><p className="text-xs text-dark-300 mt-1">{segment.reason || segment.hook}</p></button>)}</div></div><div className="soft-panel"><p className="field-label">Variants · {autoEditPlan.variants?.length || 0}</p><div className="space-y-2 mt-3 max-h-64 overflow-auto">{(autoEditPlan.variants || []).map(variant => <div className="rounded-lg border border-dark-800 p-3" key={variant.id}><div className="flex items-center justify-between gap-2"><p className="text-sm text-white">{variant.title}</p><span className="text-[11px] text-dark-500">{variant.durationSeconds}s</span></div><p className="text-xs text-dark-400 mt-1">{variant.visualStyle} · {variant.musicMood}</p>{variant.broll?.length > 0 && <p className="text-[11px] text-violet-300 mt-2">B-roll: {variant.broll.length} điểm gợi ý</p>}<p className="text-xs text-dark-300 mt-2 line-clamp-2">{variant.caption}</p></div>)}</div></div></div>
          {autoEditPlan.renderNotes?.length > 0 && <p className="text-[11px] text-dark-500">Lưu ý render: {autoEditPlan.renderNotes.join(' · ')}</p>}
        </div>}
      </section>

      {message && <div className="notice" role="status" aria-live="polite">{message}</div>}

      {!source ? (
        <VideoIntakePanel
          ratio={ratio}
          onRatioChange={setRatio}
          loadingDrive={loadingDrive}
          onOpenDrive={() => { window.location.assign('/media'); }}
          onSelectFile={(file, task) => setVideoSource(file, task === 'auto-edit' ? 'Video đã sẵn sàng. Dán transcript trong Auto Edit AI để tạo highlights.' : task === 'short-clips' ? 'Video đã sẵn sàng. Mở Auto Edit AI để tạo các Shorts.' : 'Video đã sẵn sàng để chỉnh sửa.')}
        />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] items-start">
          <section className="card">
            <div className="flex items-center justify-between gap-3 mb-4"><div className="min-w-0"><p className="text-sm font-semibold text-white truncate">{source.name}</p><p className="text-xs text-dark-500 mt-1">{displayTime(currentTime)} / {displayTime(duration)} · {RATIOS[ratio].label}</p></div><button type="button" className="btn-secondary text-xs" onClick={() => fileInputRef.current?.click()}><Upload size={14} /> Đổi video</button></div>
            <div className="flex justify-center rounded-xl bg-black/50 p-4 md:p-8"><div className="relative w-full max-w-[420px] overflow-hidden rounded-xl bg-dark-950" style={previewStyle}>
              <video ref={videoRef} src={videoUrl} className="absolute inset-0 h-full w-full" style={{ objectFit: fit }} onLoadedMetadata={onLoadedMetadata} onTimeUpdate={onTimeUpdate} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} playsInline />
              {overlayText && <div className={`absolute left-5 right-5 text-center font-semibold drop-shadow-lg ${overlayPosition === 'top' ? 'top-[10%]' : overlayPosition === 'center' ? 'top-1/2 -translate-y-1/2' : 'bottom-[10%]'}`} style={{ color: overlayColor }}>{overlayText}</div>}
              {watermark && <span className="absolute bottom-3 right-3 text-[10px] font-semibold text-white/70">WangHie</span>}
              {!playing && <button type="button" className="absolute inset-0 m-auto h-14 w-14 rounded-full bg-primary-500 text-white flex items-center justify-center shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" onClick={togglePlayback} aria-label="Phát video"><Play size={22} fill="currentColor" /></button>}
            </div></div>
            <div className="flex items-center gap-3 mt-5"><button type="button" className="h-10 w-10 rounded-lg bg-primary-500 text-white flex items-center justify-center" onClick={togglePlayback} aria-label={playing ? 'Tạm dừng video' : 'Phát video'}>{playing ? <Pause size={17} /> : <Play size={17} fill="currentColor" />}</button><div className="flex-1"><input aria-label="Vị trí phát video" type="range" min="0" max={duration || 1} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={event => { const next = Number(event.target.value); setCurrentTime(next); if (videoRef.current) videoRef.current.currentTime = next; }} className="w-full accent-primary-500" /></div><span className="text-xs text-dark-500 tabular-nums">{displayTime(trimEnd - trimStart)}</span></div>
            <div className="soft-panel mt-4"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-white">Cắt đoạn video</p><p className="text-xs text-dark-500 mt-1">Chọn điểm bắt đầu và kết thúc trước khi xuất.</p></div><span className="badge">{displayTime(trimStart)} → {displayTime(trimEnd)}</span></div><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-dark-400">Bắt đầu<input aria-label="Thời điểm bắt đầu" type="range" min="0" max={duration || 1} step="0.1" value={trimStart} onChange={event => updateTrimStart(event.target.value)} className="w-full accent-primary-500 mt-2" /></label><label className="text-xs text-dark-400">Kết thúc<input aria-label="Thời điểm kết thúc" type="range" min="0" max={duration || 1} step="0.1" value={trimEnd} onChange={event => updateTrimEnd(event.target.value)} className="w-full accent-primary-500 mt-2" /></label></div></div>
          </section>

          <section className="space-y-5">
            <section className="card"><div className="flex items-center gap-3 mb-5"><div className="brand-mark"><Maximize2 size={17} /></div><div><p className="eyebrow">Canvas</p><h2 className="text-lg font-semibold text-white mt-1">Khung hình & màu sắc</h2></div></div><div className="grid gap-4 sm:grid-cols-2"><SelectField id="studio-ratio" label="Tỷ lệ xuất" value={ratio} onChange={setRatio} options={Object.entries(RATIOS).map(([value, item]) => [value, item.label])} /><SelectField id="studio-fit" label="Cách căn video" value={fit} onChange={setFit} options={ [['cover', 'Lấp đầy khung'], ['contain', 'Giữ trọn video']] } /></div><div className="mt-5"><p className="field-label">Bộ lọc màu</p><div className="grid grid-cols-5 gap-2 mt-2">{Object.entries(FILTERS).map(([value, item]) => <button type="button" key={value} onClick={() => setFilter(value)} className={`min-h-[44px] rounded-lg border text-xs transition ${filter === value ? 'border-primary-400 bg-primary-500/10 text-primary-200' : 'border-dark-700 text-dark-400 hover:border-dark-500'}`} aria-pressed={filter === value}>{item.label}</button>)}</div></div></section>
            <section className="card"><div className="flex items-center gap-3 mb-5"><div className="brand-mark"><Type size={17} /></div><div><p className="eyebrow">Brand layer</p><h2 className="text-lg font-semibold text-white mt-1">Chữ & watermark</h2></div></div><label className="field-label" htmlFor="overlay-text">Caption trên video</label><input id="overlay-text" className="input-field mt-2 w-full" value={overlayText} onChange={event => setOverlayText(event.target.value)} placeholder="Ví dụ: Ưu đãi cuối tuần" maxLength={80} /><div className="grid gap-4 sm:grid-cols-2 mt-4"><SelectField id="overlay-position" label="Vị trí caption" value={overlayPosition} onChange={setOverlayPosition} options={[['top', 'Phía trên'], ['center', 'Chính giữa'], ['bottom', 'Phía dưới']]} /><label className="field-label" htmlFor="overlay-color">Màu chữ<input id="overlay-color" className="h-10 w-full mt-2 rounded-lg bg-dark-900 border border-dark-700 p-1 cursor-pointer" type="color" value={overlayColor} onChange={event => setOverlayColor(event.target.value)} /></label></div><div className="mt-4"><Toggle label="Hiện watermark WangHie" checked={watermark} onChange={setWatermark} /></div></section>
            <section className="card"><div className="flex items-center gap-3 mb-5"><div className="brand-mark"><SlidersHorizontal size={17} /></div><div><p className="eyebrow">Playback</p><h2 className="text-lg font-semibold text-white mt-1">Âm lượng & tốc độ</h2></div></div><div className="grid gap-4 sm:grid-cols-2"><SelectField id="studio-speed" label="Tốc độ" value={String(speed)} onChange={value => setSpeed(Number(value))} options={ [['0.75', '0.75×'], ['1', '1× · Chuẩn'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['2', '2×'] ]} /><label className="field-label" htmlFor="studio-volume">Âm lượng · {muted ? 'Tắt tiếng' : `${Math.round(volume * 100)}%`}<input id="studio-volume" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={event => { setVolume(Number(event.target.value)); setMuted(false); }} className="w-full accent-primary-500 mt-3" /></label></div><button type="button" className="btn-secondary mt-4" onClick={() => setMuted(current => !current)}>{muted ? <VolumeX size={15} /> : <Volume2 size={15} />}{muted ? 'Bật tiếng' : 'Tắt tiếng'}</button></section>
            <section className="card border-primary-800/40"><div className="flex items-start gap-3"><div className="brand-mark"><Sparkles size={17} /></div><div><h2 className="text-lg font-semibold text-white">Xuất bản preview</h2><p className="text-xs text-dark-400 leading-5 mt-1">Render ngay trên trình duyệt, không upload video gốc lên server.</p></div></div><button type="button" className="btn-primary w-full mt-5" onClick={exportVideo} disabled={exporting}>{exporting ? <><Loader2 size={15} className="animate-spin" /> Đang render...</> : <><Download size={15} /> Xuất video đã chỉnh</>}</button><p className="text-[11px] text-dark-500 leading-5 mt-3">Bản xuất hiện tại là WebM để giữ xử lý nhẹ và riêng tư. Dùng Chrome/Edge để có kết quả tốt nhất.</p></section>
          </section>
        </div>
      )}

      <input ref={fileInputRef} type="file" accept="video/*" className="sr-only" onChange={event => event.target.files?.[0] && setVideoSource(event.target.files[0])} />
      <div className="soft-panel flex items-start gap-3"><Music2 size={16} className="text-primary-300 mt-0.5 shrink-0" /><p className="text-xs text-dark-400 leading-5">Gợi ý workflow: chỉnh video ở đây, tải bản xuất xuống, sau đó đưa vào Google Drive để Auto Campaign có thể đọc và đăng lên Facebook.</p></div>
    </div>
  );
}

function SelectField({ id, label, value, onChange, options }) {
  return <div><label className="field-label" htmlFor={id}>{label}</label><select id={id} className="select-field mt-2 w-full" value={value} onChange={event => onChange(event.target.value)}>{options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}</select></div>;
}

function Toggle({ label, checked, onChange }) {
  return <label className="soft-panel flex items-center justify-between gap-3 cursor-pointer min-h-[52px]"><span className="text-sm text-dark-100">{label}</span><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} aria-label={label} /></label>;
}
