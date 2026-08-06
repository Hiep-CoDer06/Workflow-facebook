'use client';

import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/components/ToastProvider';
import MediaBrowser from '@/components/MediaBrowser';
import { formatLocalDateTime, getBrowserTimeZone, localDateTimeToUtc, utcToLocalDateTime } from '@/lib/time';

const PIPELINE_STEPS = [
  { id: 1, label: 'Kịch bản', hint: 'Chủ đề & nội dung gốc', icon: '✧' },
  { id: 2, label: 'Cấu hình', hint: 'Lịch & quy tắc đăng', icon: '⌘' },
  { id: 3, label: 'Danh sách media', hint: 'Chọn ảnh hoặc video', icon: '▦' },
  { id: 4, label: 'Lưới media', hint: 'Duyệt & xuất bản', icon: '◈' },
];

const DEFAULT_FORM = {
  title: '',
  content: '',
  platform: 'facebook',
  status: 'draft',
  approval_status: 'draft',
  scheduled_at: '',
  media_url: '',
  media_type: 'none',
  auto_publish: true,
};

function formatTime(value) {
  return new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export default function PipelineComposer() {
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [aiTopic, setAiTopic] = useState('');
  const [aiTone, setAiTone] = useState('chuyên nghiệp, thân thiện');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiToolsLoading, setAiToolsLoading] = useState(false);
  const [variants, setVariants] = useState([]);
  const [batchTopics, setBatchTopics] = useState('');
  const [batchTone, setBatchTone] = useState('chuyên nghiệp, thân thiện');
  const [batchResults, setBatchResults] = useState([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [showMediaBrowser, setShowMediaBrowser] = useState(false);
  const [saveToSheet, setSaveToSheet] = useState(true);
  const [veoPrompt, setVeoPrompt] = useState('');
  const [veoAspect, setVeoAspect] = useState('9:16');
  const [veoDuration, setVeoDuration] = useState(8);
  const [veoLoading, setVeoLoading] = useState(false);
  const [veoStatus, setVeoStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [queueRunning, setQueueRunning] = useState(false);
  const [facebookStatus, setFacebookStatus] = useState(null);
  const [health, setHealth] = useState(null);
  const [rightTab, setRightTab] = useState('preview');
  const [savedPost, setSavedPost] = useState(null);
  const [queueResult, setQueueResult] = useState(null);
  const [guardResult, setGuardResult] = useState(null);
  const [logs, setLogs] = useState([
    { id: 1, type: 'info', text: 'Workspace WangHie sẵn sàng.', time: formatTime(Date.now()) },
  ]);

  const updateForm = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const addLog = (text, type = 'info') => {
    setLogs(current => [
      { id: Date.now() + Math.random(), type, text, time: formatTime(Date.now()) },
      ...current,
    ].slice(0, 12));
  };

  useEffect(() => {
    Promise.all([
      fetch('/api/templates').then(res => res.json()).catch(() => []),
      fetch('/api/facebook').then(res => res.json()).catch(() => ({ configured: false })),
      fetch('/api/health').then(res => res.json()).catch(() => null),
    ]).then(([templateData, facebookData, healthData]) => {
      if (Array.isArray(templateData)) setTemplates(templateData);
      setFacebookStatus(facebookData);
      setHealth(healthData);
    });
  }, []);

  const scenes = useMemo(() => {
    const source = form.content.trim();
    if (!source) return ['Chưa có nội dung để phân cảnh.'];
    const parts = source.split(/(?<=[.!?])\s+/).filter(Boolean);
    return (parts.length > 1 ? parts : [source]).slice(0, 4);
  }, [form.content]);

  const completedSteps = useMemo(() => ({
    1: Boolean(form.content.trim()),
    2: Boolean(form.scheduled_at || form.approval_status === 'approved'),
    3: Boolean(selectedMedia),
    4: Boolean(savedPost || queueResult),
  }), [form, selectedMedia, savedPost, queueResult]);

  // This value is used by step 2, so keep it in component scope rather than
  // declaring it later inside the step 4 branch.
  const minimumSchedule = utcToLocalDateTime(new Date().toISOString());

  const handleGenerate = async () => {
    if (!aiTopic.trim()) {
      toast('Nhập chủ đề trước khi tạo nội dung.', 'error');
      return;
    }
    setAiLoading(true);
    addLog('Đang gửi chủ đề cho AI Content Generator...');
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: aiTopic, tone: aiTone, platform: 'facebook' }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể tạo nội dung');
      setForm(current => ({ ...current, title: aiTopic, content: data.content, approval_status: 'draft' }));
      addLog('AI đã tạo xong bản nháp nội dung.', 'success');
      toast('Đã tạo nội dung bằng AI.', 'success');
    } catch (error) {
      addLog(error.message, 'error');
      toast(error.message, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleBatchGenerate = async () => {
    const topics = batchTopics.split('\n').map(item => item.trim()).filter(Boolean).slice(0, 5);
    if (!topics.length) {
      toast('Nhập ít nhất một chủ đề, mỗi dòng một chủ đề.', 'error');
      return;
    }
    setBatchLoading(true);
    setBatchResults([]);
    try {
      const response = await fetch('/api/ai/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topics, tone: batchTone }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể tạo hàng loạt');
      setBatchResults(data.results || []);
      addLog(`AI đã tạo ${data.results?.filter(item => item.success).length || 0} bản nháp hàng loạt.`, 'success');
    } catch (error) {
      addLog(error.message, 'error');
      toast(error.message, 'error');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleUseTemplate = () => {
    const template = templates.find(item => String(item.id) === String(selectedTemplate));
    if (!template) return;
    setForm(current => ({ ...current, content: template.content, approval_status: 'draft' }));
    setAiTone(template.tone || aiTone);
    addLog(`Đã áp dụng template “${template.name}”.`, 'success');
    toast('Đã áp dụng template.', 'success');
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim() || !form.content.trim()) {
      toast('Nhập tên template và nội dung trước khi lưu.', 'error');
      return;
    }
    try {
      const response = await fetch('/api/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: templateName, tone: aiTone, content: form.content }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể lưu template');
      setTemplates(current => [data, ...current]);
      setTemplateName('');
      toast('Đã lưu template.', 'success');
      addLog(`Đã lưu template “${data.name}”.`, 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  const handleAIVariants = async () => {
    if (!form.content.trim()) {
      toast('Hãy nhập nội dung trước.', 'error');
      return;
    }
    setAiToolsLoading(true);
    try {
      const response = await fetch('/api/ai/variants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: form.content }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể tạo biến thể');
      setVariants(data.variants || []);
      toast('Đã tạo các biến thể nội dung.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setAiToolsLoading(false);
    }
  };

  const handleRepurpose = async (format) => {
    if (!form.content.trim()) {
      toast('Hãy nhập nội dung trước.', 'error');
      return;
    }
    setAiToolsLoading(true);
    try {
      const response = await fetch('/api/ai/repurpose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: form.content, format }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể chuyển đổi nội dung');
      updateForm('content', data.content);
      toast('Đã cập nhật nội dung bằng AI.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setAiToolsLoading(false);
    }
  };

  const handleVeoGenerate = async () => {
    if (!veoPrompt.trim()) {
      toast('Nhập mô tả video trước.', 'error');
      return;
    }
    setVeoLoading(true);
    setVeoStatus('Đang gửi yêu cầu tạo video...');
    try {
      const response = await fetch('/api/veo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: veoPrompt, aspectRatio: veoAspect, duration: veoDuration }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể tạo video');
      const operationName = data.operationName;
      setVeoStatus('Video đang được tạo, có thể mất 1–3 phút...');
      const pollInterval = setInterval(async () => {
        try {
          const pollResponse = await fetch(`/api/veo?operation=${encodeURIComponent(operationName)}`);
          const pollData = await pollResponse.json();
          if (!pollData.done) return;
          clearInterval(pollInterval);
          if (pollData.videoUrl) {
            updateForm('media_url', pollData.videoUrl);
            updateForm('media_type', 'video');
            setVeoStatus('Video đã tạo xong và sẵn sàng xuất bản.');
            addLog('Veo đã hoàn tất video.', 'success');
          } else {
            setVeoStatus('Video hoàn tất nhưng chưa có URL tải xuống.');
          }
          setVeoLoading(false);
        } catch (error) {
          clearInterval(pollInterval);
          setVeoStatus(error.message);
          setVeoLoading(false);
        }
      }, 15000);
    } catch (error) {
      setVeoLoading(false);
      setVeoStatus('');
      toast(error.message, 'error');
    }
  };

  const handleMediaSelect = (file) => {
    setSelectedMedia(file);
    updateForm('media_type', file.isVideo ? 'video' : 'photo');
    addLog(`Đã chọn ${file.isVideo ? 'video' : 'ảnh'} “${file.name}”.`, 'success');
  };

  const handleSave = async (mode = 'draft') => {
    if (!form.content.trim()) {
      toast('Vui lòng nhập nội dung bài viết.', 'error');
      setStep(1);
      return;
    }
    if (mode === 'queue' && !form.scheduled_at) {
      toast('Chọn thời gian trước khi đưa vào hàng đợi.', 'error');
      setStep(2);
      return;
    }
    if (mode === 'queue' && !form.auto_publish) {
      toast('Bật “Tự động đăng lên Facebook” trước khi đưa bài vào hàng đợi.', 'error');
      setStep(2);
      return;
    }
    if (mode === 'queue' && form.approval_status !== 'approved') {
      toast('Chuyển trạng thái duyệt sang “Đã duyệt” trước khi tự động đăng.', 'error');
      setStep(2);
      return;
    }

    setSaving(true);
    const status = mode === 'queue' ? 'scheduled' : 'draft';
    const scheduledAtUtc = form.scheduled_at ? localDateTimeToUtc(form.scheduled_at) : null;
    try {
      const guardResponse = await fetch('/api/guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: form.content, scheduled_at: scheduledAtUtc, media_type: selectedMedia ? (selectedMedia.isVideo ? 'video' : 'photo') : form.media_type }),
      });
      const guard = await guardResponse.json().catch(() => ({}));
      setGuardResult(guard);
      if (!guardResponse.ok || guard.error) throw new Error(guard.error || 'Không thể kiểm tra publish guard');
      if (guard.blocked && mode !== 'draft') {
        const blocker = guard.blockers?.[0]?.detail || 'Nội dung chưa vượt qua kiểm tra an toàn.';
        addLog(`Publish Guard chặn thao tác: ${blocker}`, 'error');
        toast(blocker, 'error');
        setStep(4);
        return;
      }
      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          status,
          scheduled_at: scheduledAtUtc,
          scheduled_timezone: form.scheduled_at ? getBrowserTimeZone() : null,
          approval_status: mode === 'publish' ? 'approved' : form.approval_status,
          drive_file_id: selectedMedia?.id || null,
          media_type: selectedMedia ? (selectedMedia.isVideo ? 'video' : 'photo') : form.media_type,
          ai_generated: Boolean(aiTopic),
        }),
      });
      const post = await response.json();
      if (!response.ok || post.error) throw new Error(post.error || 'Không thể lưu bài viết');

      if (saveToSheet) {
        await fetch('/api/sheets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'append',
            topic: form.title || aiTopic || '',
            tone: aiTone,
            content: form.content,
            status: mode === 'queue' ? 'Chờ đăng' : 'Bản nháp',
          }),
        }).catch(() => addLog('Không thể đồng bộ Google Sheet, nhưng bài vẫn đã lưu trong WangHie.', 'error'));
      }

      setSavedPost(post);
      if (mode === 'publish') {
        const publishResponse = await fetch('/api/facebook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postId: post.id,
            content: post.content,
            mediaUrl: form.media_url || null,
            mediaType: selectedMedia ? (selectedMedia.isVideo ? 'video' : 'photo') : form.media_type,
            driveFileId: selectedMedia?.id || post.drive_file_id || null,
            source: 'pipeline',
          }),
        });
        const publishData = await publishResponse.json();
        if (!publishResponse.ok || publishData.error) throw new Error(publishData.error || 'Facebook không thể đăng bài');
        setQueueResult(publishData);
        addLog('Bài viết đã được đăng lên Facebook.', 'success');
        toast('Đăng bài Facebook thành công.', 'success');
      } else if (mode === 'queue') {
        addLog(`Bài viết đã vào hàng đợi, chờ đăng lúc ${formatLocalDateTime(scheduledAtUtc)} (${getBrowserTimeZone()}).`, 'success');
        toast('Đã đưa bài vào hàng đợi tự động.', 'success');
      } else {
        addLog('Đã lưu bản nháp vào workspace.', 'success');
        toast('Đã lưu bản nháp.', 'success');
      }
      setStep(4);
    } catch (error) {
      addLog(error.message, 'error');
      toast(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunQueue = async () => {
    setQueueRunning(true);
    addLog('Đang kiểm tra hàng đợi tự động...');
    try {
      const response = await fetch('/api/scheduler', { method: 'POST' });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể chạy hàng đợi');
      setQueueResult(data);
      addLog(`Đã xử lý ${data.processed || 0} bài trong hàng đợi.`, 'success');
      toast(`Đã xử lý ${data.processed || 0} bài tự động.`, 'success');
    } catch (error) {
      addLog(error.message, 'error');
      toast(error.message.includes('key') ? 'Scheduler cần SCHEDULER_KEY hoặc tài khoản workspace được cấp quyền.' : error.message, 'error');
    } finally {
      setQueueRunning(false);
    }
  };

  const resetPipeline = () => {
    setForm(DEFAULT_FORM);
    setSelectedMedia(null);
    setSavedPost(null);
    setQueueResult(null);
    setVariants([]);
    setStep(1);
    addLog('Đã tạo workspace pipeline mới.');
  };

  const renderStepContent = () => {
    if (step === 1) {
      return (
        <div className="space-y-4">
          <div className="card border-primary-800/40">
            <div className="flex items-start justify-between gap-4 mb-5"><div><p className="eyebrow">Bước 1 · Kịch bản</p><h2 className="text-xl font-bold text-white mt-1">Nhập văn bản gốc / chủ đề</h2><p className="text-sm text-dark-400 mt-2">WangHie sẽ biến ý tưởng thành một bài Facebook sẵn sàng duyệt.</p></div><span className="status-chip status-chip-active">ĐANG SOẠN</span></div>
            <div className="grid lg:grid-cols-[1.1fr_.9fr] gap-4"><div><label className="field-label">Chủ đề hoặc prompt</label><textarea className="textarea-field h-36" value={aiTopic} onChange={event => setAiTopic(event.target.value)} placeholder="Ví dụ: Ra mắt sản phẩm mới, ưu đãi cuối tuần, câu chuyện thương hiệu..." /><div className="flex flex-wrap gap-2 mt-3"><select className="select-field flex-1 min-w-[190px]" value={aiTone} onChange={event => setAiTone(event.target.value)}><option>chuyên nghiệp, thân thiện</option><option>hài hước, vui vẻ</option><option>trẻ trung, năng động</option><option>sang trọng, tinh tế</option></select><button className="btn-primary whitespace-nowrap" onClick={handleGenerate} disabled={aiLoading}>{aiLoading ? 'Đang viết...' : '✧ Tạo bằng AI'}</button></div></div><div className="soft-panel"><div className="flex items-center justify-between mb-3"><p className="field-label mb-0">Tiến trình phân cảnh</p><span className="status-chip status-chip-success">{form.content ? `${scenes.length} phân cảnh` : '0 phân cảnh'}</span></div><div className="space-y-2">{scenes.map((scene, index) => <div key={`${scene}-${index}`} className="scene-row"><span>{String(index + 1).padStart(2, '0')}</span><p>{scene}</p></div>)}</div></div></div>
          </div>

          <div className="card"><div className="flex items-center justify-between gap-3 mb-3"><div><p className="eyebrow">Biên tập</p><h3 className="text-base font-semibold text-white mt-1">Nội dung bài viết</h3></div><span className="text-xs text-dark-500">{form.content.length} ký tự</span></div><input className="input-field mb-3" value={form.title} onChange={event => updateForm('title', event.target.value)} placeholder="Tiêu đề nội bộ (tuỳ chọn)" /><textarea className="textarea-field h-60" value={form.content} onChange={event => updateForm('content', event.target.value)} placeholder="Nội dung Facebook sau khi AI tạo sẽ xuất hiện ở đây..." /><div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-dark-800"><span className="text-xs text-dark-500 mr-auto">AI hỗ trợ biên tập</span><button className="btn-secondary text-xs" onClick={handleAIVariants} disabled={aiToolsLoading || !form.content}>Tạo 3 biến thể</button><button className="btn-secondary text-xs" onClick={() => handleRepurpose('short')} disabled={aiToolsLoading || !form.content}>Rút gọn</button><button className="btn-secondary text-xs" onClick={() => handleRepurpose('cta')} disabled={aiToolsLoading || !form.content}>Tối ưu CTA</button></div>{variants.length > 0 && <div className="grid gap-2 mt-3">{variants.map((variant, index) => <button key={index} className="soft-panel text-left hover:border-primary-700/60" onClick={() => updateForm('content', variant)}><p className="text-[10px] text-primary-300 mb-1">Biến thể {index + 1} · bấm để dùng</p><p className="text-xs text-dark-400 line-clamp-3 whitespace-pre-wrap">{variant}</p></button>)}</div>}</div>

          <div className="grid lg:grid-cols-2 gap-4"><div className="card"><div className="flex items-center justify-between mb-3"><div><p className="eyebrow">Nội dung dùng lại</p><h3 className="text-sm font-semibold text-white mt-1">Template Facebook</h3></div><span className="count-pill">{templates.length}</span></div>{templates.length > 0 ? <div className="flex gap-2"><select className="select-field flex-1" value={selectedTemplate} onChange={event => setSelectedTemplate(event.target.value)}><option value="">Chọn template...</option>{templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}</select><button className="btn-secondary text-xs" disabled={!selectedTemplate} onClick={handleUseTemplate}>Dùng</button></div> : <p className="text-xs text-dark-500">Lưu nội dung hay dùng thành template để tạo nhanh hơn.</p>}<div className="flex gap-2 mt-3"><input className="input-field min-w-0" value={templateName} onChange={event => setTemplateName(event.target.value)} placeholder="Tên template mới" /><button className="btn-secondary text-xs whitespace-nowrap" onClick={handleSaveTemplate}>Lưu mẫu</button></div></div><div className="card border-violet-800/30"><div className="flex items-center justify-between mb-3"><div><p className="eyebrow text-violet-300">Batch AI</p><h3 className="text-sm font-semibold text-white mt-1">Tạo nhiều bài một lần</h3></div><span className="text-xs text-dark-500">Tối đa 5</span></div><textarea className="textarea-field h-24" value={batchTopics} onChange={event => setBatchTopics(event.target.value)} placeholder={'Mỗi dòng một chủ đề\nRa mắt sản phẩm mới\nTips chăm sóc khách hàng'} /><div className="flex gap-2 mt-2"><select className="select-field flex-1" value={batchTone} onChange={event => setBatchTone(event.target.value)}><option>chuyên nghiệp, thân thiện</option><option>trẻ trung, năng động</option><option>sang trọng, tinh tế</option></select><button className="btn-secondary text-xs" onClick={handleBatchGenerate} disabled={batchLoading}>{batchLoading ? 'Đang tạo...' : 'Tạo hàng loạt'}</button></div>{batchResults.length > 0 && <div className="space-y-2 mt-3">{batchResults.map(result => <button key={result.topic} className="soft-panel w-full text-left" onClick={() => { if (result.success) { updateForm('title', result.topic); updateForm('content', result.content); } }}><p className="text-xs text-dark-200 font-medium">{result.topic}</p><p className="text-[11px] text-dark-500 line-clamp-2 mt-1">{result.content || result.error}</p></button>)}</div>}</div></div>
        </div>
      );
    }

    if (step === 2) {
      return (
        <div className="space-y-4"><div className="card"><p className="eyebrow">Bước 2 · Cấu hình</p><h2 className="text-xl font-bold text-white mt-1">Thiết lập quy tắc xuất bản</h2><p className="text-sm text-dark-400 mt-2">Chọn Fanpage, thời gian và cách WangHie đưa bài vào hàng đợi.</p><div className="grid md:grid-cols-2 gap-4 mt-6"><div><label className="field-label">Nền tảng</label><div className="platform-select"><span className="platform-mark">f</span><div><strong>Facebook</strong><small>Fanpage đang kết nối</small></div><span className="ml-auto text-emerald-300">●</span></div></div><div><label className="field-label">Trạng thái duyệt</label><select className="select-field w-full" value={form.approval_status} onChange={event => updateForm('approval_status', event.target.value)}><option value="draft">Bản nháp — cần duyệt</option><option value="approved">Đã duyệt — sẵn sàng đăng</option></select></div><div><label className="field-label">Thời gian đăng tự động</label><input type="datetime-local" className="input-field" min={minimumSchedule} value={form.scheduled_at} onChange={event => updateForm('scheduled_at', event.target.value)} /><p className="text-[11px] text-dark-500 mt-2">Hiển thị theo giờ máy của bạn: {getBrowserTimeZone()}. WangHie lưu UTC để không lệch giờ khi server đổi timezone.</p></div><div><label className="field-label">Chế độ tự động</label><label className="toggle-card"><input type="checkbox" checked={form.auto_publish} onChange={event => updateForm('auto_publish', event.target.checked)} /><span><strong>Tự động đăng lên Facebook</strong><small>Bài đã đến hạn sẽ được publish qua hàng đợi an toàn.</small></span><span className={`toggle-dot ${form.auto_publish ? 'toggle-dot-on' : ''}`} /></label></div></div></div><div className="grid md:grid-cols-3 gap-3"><div className="soft-panel"><span className="text-xs text-dark-500">Facebook</span><p className={facebookStatus?.configured ? 'text-emerald-300 mt-1' : 'text-amber-300 mt-1'}>{facebookStatus?.configured ? (facebookStatus.pageName || 'Đã kết nối') : 'Chưa cấu hình'}</p></div><div className="soft-panel"><span className="text-xs text-dark-500">Bài đến hạn</span><p className="text-dark-100 mt-1">{health?.scheduler?.due ?? '—'}</p></div><div className="soft-panel"><span className="text-xs text-dark-500">Cơ chế retry</span><p className="text-dark-100 mt-1">Tối đa 3 lần</p></div></div><div className="notice"><strong>Để tự động hoàn toàn:</strong> cấu hình cron/server gọi <code className="text-primary-200">POST /api/scheduler</code> mỗi phút. Bạn cũng có thể bấm “Chạy hàng đợi” trong panel bên phải để kiểm tra ngay.</div></div>
      );
    }

    if (step === 3) {
      return (
        <div className="space-y-4"><div className="card"><div className="flex items-start justify-between gap-4 mb-5"><div><p className="eyebrow">Bước 3 · Danh sách media</p><h2 className="text-xl font-bold text-white mt-1">Chọn tài sản hình ảnh</h2><p className="text-sm text-dark-400 mt-2">Lấy media từ Google Drive để bài đăng có định dạng trực quan hơn.</p></div><button className="btn-secondary text-sm" onClick={() => setShowMediaBrowser(current => !current)}>{showMediaBrowser ? 'Đóng danh sách' : 'Mở Google Drive'}</button></div>{selectedMedia ? <div className="selected-media-card"><div className="media-thumb">{selectedMedia.thumbnail ? <img src={selectedMedia.thumbnail} alt={selectedMedia.name} /> : <span>{selectedMedia.isVideo ? '▶' : '▧'}</span>}</div><div className="min-w-0"><p className="text-sm font-semibold text-white truncate">{selectedMedia.name}</p><p className="text-xs text-dark-500 mt-1">{selectedMedia.isVideo ? 'Video' : 'Ảnh'} · đã chọn cho bài Facebook</p></div><button className="icon-button ml-auto" aria-label="Bỏ chọn media" onClick={() => { setSelectedMedia(null); updateForm('media_type', 'none'); }}>×</button></div> : <div className="empty-media"><span>▧</span><p>Chưa có media được chọn</p><small>Mở Google Drive để chọn ảnh hoặc video.</small></div>}{showMediaBrowser && <div className="mt-5 pt-5 border-t border-dark-800"><MediaBrowser onSelect={handleMediaSelect} selected={selectedMedia} /></div>}</div><div className="card border-violet-800/30"><div className="flex items-center justify-between mb-4"><div><p className="eyebrow text-violet-300">AI Video</p><h3 className="text-base font-semibold text-white mt-1">Tạo media mới bằng Veo</h3></div><span className="status-chip status-chip-muted">Tuỳ chọn</span></div><textarea className="textarea-field h-24" value={veoPrompt} onChange={event => setVeoPrompt(event.target.value)} placeholder="Mô tả video ngắn muốn tạo..." /><div className="flex flex-wrap gap-2 mt-3"><select className="select-field flex-1" value={veoAspect} onChange={event => setVeoAspect(event.target.value)}><option value="9:16">9:16 · Reels</option><option value="16:9">16:9 · Ngang</option><option value="1:1">1:1 · Vuông</option></select><select className="select-field w-32" value={veoDuration} onChange={event => setVeoDuration(Number(event.target.value))}><option value={5}>5 giây</option><option value={8}>8 giây</option></select><button className="btn-secondary" onClick={handleVeoGenerate} disabled={veoLoading}>{veoLoading ? 'Đang tạo...' : 'Tạo video'}</button></div>{veoStatus && <p className="text-xs text-primary-300 mt-3">{veoStatus}</p>}</div></div>
      );
    }

    return (
      <div className="space-y-4"><div className="card"><div className="flex items-start justify-between gap-4 mb-5"><div><p className="eyebrow">Bước 4 · Lưới media</p><h2 className="text-xl font-bold text-white mt-1">Duyệt lần cuối & xuất bản</h2><p className="text-sm text-dark-400 mt-2">Kiểm tra nội dung, media, lịch đăng trước khi đưa vào hệ thống.</p></div><span className={savedPost ? 'status-chip status-chip-success' : 'status-chip status-chip-active'}>{savedPost ? 'ĐÃ LƯU' : 'CHỜ XUẤT BẢN'}</span></div><div className="review-grid"><div><p className="field-label">Nội dung Facebook</p><div className="review-copy">{form.content || 'Chưa có nội dung.'}</div></div><div><p className="field-label">Media đã chọn</p>{selectedMedia ? <div className="review-media">{selectedMedia.thumbnail ? <img src={selectedMedia.thumbnail} alt={selectedMedia.name} /> : <span>{selectedMedia.isVideo ? '▶' : '▧'}</span>}<p>{selectedMedia.name}</p></div> : <div className="empty-media compact"><span>○</span><p>Đăng text only</p></div>}</div></div>{guardResult && <div className={`notice mt-4 ${guardResult.blocked ? 'border-red-800/50 text-red-200' : 'border-emerald-800/50 text-emerald-200'}`}><strong>Publish Guard {guardResult.score}%</strong><p className="text-xs mt-1">{guardResult.blocked ? guardResult.blockers?.map(item => item.detail).join(' ') : 'Nội dung đã vượt qua các kiểm tra quan trọng.'}</p></div>}</div><div className="card"><div className="flex items-center justify-between mb-4"><div><p className="eyebrow">Automation queue</p><h3 className="text-base font-semibold text-white mt-1">Trạng thái xuất bản</h3></div><button className="btn-secondary text-xs" onClick={handleRunQueue} disabled={queueRunning}>{queueRunning ? 'Đang chạy...' : 'Chạy hàng đợi'}</button></div><div className="queue-timeline"><div className="queue-line" />{[['Nội dung', completedSteps[1] ? 'Đã hoàn tất' : 'Đang chờ'], ['Cấu hình', form.scheduled_at ? `Đăng lúc ${form.scheduled_at}` : 'Chưa đặt lịch'], ['Facebook', queueResult?.post_link || (savedPost ? 'Đã lưu, chờ scheduler' : 'Chưa gửi')]].map(([label, value], index) => <div className="queue-item" key={label}><span className={`queue-dot ${index === 2 && queueResult ? 'queue-dot-success' : ''}`} /><div><p>{label}</p><small>{value}</small></div></div>)}</div></div></div>
    );
  };

  return (
    <div className="pipeline-workspace animate-fadeIn">
      <header className="pipeline-toolbar"><div className="flex items-center gap-3 min-w-0"><div className="pipeline-brand-mark">W</div><div className="min-w-0"><p className="text-[10px] uppercase tracking-[0.2em] text-primary-300 font-bold">WangHie</p><h1 className="text-sm font-bold text-white truncate">Facebook Content Pipeline</h1></div></div><div className="hidden xl:flex items-center gap-2 ml-8 text-xs text-dark-500"><span className="toolbar-pill">Dự án mới</span><span>·</span><span>Facebook Page</span><span>·</span><span>{form.content ? '1 bài viết' : '0 bài viết'}</span></div><div className="ml-auto flex items-center gap-2"><span className="hidden md:inline-flex status-chip status-chip-success">● Facebook</span><button className="btn-secondary text-xs" onClick={resetPipeline}>Đặt lại dự án</button><button className="btn-secondary text-xs" onClick={() => handleSave('draft')} disabled={saving}>Lưu nháp</button></div></header>
      <div className="pipeline-layout mt-4"><aside className="pipeline-sidebar"><div className="pipeline-side-heading"><span>Điều hướng pipeline</span><span className="text-dark-500">{step}/4</span></div><nav className="space-y-2">{PIPELINE_STEPS.map(item => <button key={item.id} onClick={() => setStep(item.id)} className={`pipeline-nav-item ${step === item.id ? 'pipeline-nav-active' : ''}`}><span className="pipeline-nav-icon">{completedSteps[item.id] ? '✓' : item.icon}</span><span className="text-left"><strong>{item.id}. {item.label}</strong><small>{item.hint}</small></span></button>)}</nav><div className="pipeline-side-footer"><span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.8)]" /><span>Autosave workspace</span></div></aside><main className="pipeline-main"><div className="pipeline-modebar"><div><p className="text-[10px] uppercase tracking-[0.16em] text-dark-500 font-bold">Loại nội dung</p><p className="text-sm font-semibold text-white mt-1">Bài viết Facebook</p></div><div className="pipeline-mode-option pipeline-mode-selected"><span>f</span><small>Facebook</small></div><div className="pipeline-mode-option opacity-40"><span>▧</span><small>Ảnh / Video</small></div><div className="pipeline-mode-option opacity-40"><span>✦</span><small>AI content</small></div><div className="ml-auto hidden md:block text-right"><p className="text-[10px] uppercase tracking-[0.16em] text-dark-500 font-bold">Tự động hóa</p><p className="text-sm text-emerald-300 mt-1">{form.auto_publish ? 'Đang bật' : 'Tắt'}</p></div></div>{renderStepContent()}<div className="pipeline-actions"><button className="btn-secondary" onClick={() => setStep(current => Math.max(1, current - 1))} disabled={step === 1}>← Quay lại</button><div className="flex flex-wrap justify-end gap-2">{step < 4 ? <button className="btn-primary" onClick={() => setStep(current => Math.min(4, current + 1))}>Tiếp tục sang bước {step + 1} →</button> : <><button className="btn-secondary" onClick={() => handleSave('queue')} disabled={saving}>{saving ? 'Đang lưu...' : 'Đưa vào hàng đợi'}</button><button className="btn-primary" onClick={() => handleSave('publish')} disabled={saving}>{saving ? 'Đang xử lý...' : 'Đăng ngay lên Facebook'}</button></>}</div></div></main><aside className="pipeline-preview-panel"><div className="pipeline-preview-tabs">{[['preview', 'Xem trước'], ['properties', 'Thuộc tính'], ['logs', 'Logs']].map(([id, label]) => <button key={id} onClick={() => setRightTab(id)} className={rightTab === id ? 'active' : ''}>{label}</button>)}</div>{rightTab === 'preview' && <div className="space-y-3"><div className="flex items-center justify-between"><p className="eyebrow">Live preview</p><span className="text-[10px] text-dark-500">Facebook post</span></div><div className="facebook-preview"><div className="flex items-center gap-2 mb-3"><div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-white text-xs font-bold">W</div><div><p className="text-xs font-semibold text-dark-900">{facebookStatus?.pageName || 'WangHie Page'}</p><p className="text-[10px] text-dark-500">Vừa xong · Public</p></div></div><p className="text-xs text-dark-800 whitespace-pre-wrap leading-5">{form.content ? `${form.content.slice(0, 420)}${form.content.length > 420 ? '…' : ''}` : 'Chưa có nội dung preview.'}</p>{selectedMedia ? <div className="facebook-media mt-3">{selectedMedia.thumbnail ? <img src={selectedMedia.thumbnail} alt={selectedMedia.name} /> : <span>{selectedMedia.isVideo ? '▶ Video' : '▧ Ảnh'}</span>}</div> : <div className="facebook-media facebook-media-empty mt-3">Chưa có ảnh preview</div>}<div className="flex justify-between text-[10px] text-dark-500 mt-3 pt-2 border-t border-gray-200"><span>♡ Thích</span><span>◌ Bình luận</span><span>↗ Chia sẻ</span></div></div><button className="btn-primary w-full" onClick={() => handleSave('publish')} disabled={saving || !form.content}>{saving ? 'Đang xuất bản...' : 'Đóng & đăng bài'}</button></div>}{rightTab === 'properties' && <div className="space-y-3"><p className="eyebrow">Properties</p><div className="property-list"><div><span>Platform</span><strong>Facebook</strong></div><div><span>Approval</span><strong>{form.approval_status === 'approved' ? 'Approved' : 'Draft'}</strong></div><div><span>Schedule</span><strong>{form.scheduled_at || 'Manual'}</strong></div><div><span>Media</span><strong>{selectedMedia ? selectedMedia.name : 'Text only'}</strong></div><div><span>Retry policy</span><strong>3 attempts</strong></div></div><div className="notice text-xs">{facebookStatus?.configured ? 'Fanpage đã sẵn sàng nhận bài.' : 'Kết nối Fanpage trong Settings trước khi đăng thật.'}</div></div>}{rightTab === 'logs' && <div className="space-y-3"><div className="flex items-center justify-between"><p className="eyebrow">Activity logs</p><span className="text-[10px] text-dark-500">{logs.length} events</span></div><div className="logs-list">{logs.map(log => <div className="log-row" key={log.id}><span className={`log-dot log-dot-${log.type}`} /><div><p>{log.text}</p><small>{log.time}</small></div></div>)}</div></div>}</aside></div>
    </div>
  );
}
