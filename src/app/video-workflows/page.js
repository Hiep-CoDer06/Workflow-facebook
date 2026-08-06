'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Film, Loader2, Save, Sparkles, Wand2 } from 'lucide-react';

const WORKFLOWS = [
  ['text_to_video', 'Văn bản → video', 'Ý tưởng hoặc chủ đề thành video ngắn'],
  ['article_to_video', 'Bài viết → video', 'Tóm tắt bài viết thành nội dung dễ xem'],
  ['script_to_scenes', 'Kịch bản → phân cảnh', 'Biến script thành storyboard rõ ràng'],
  ['slides_to_video', 'Slide → video', 'Tạo voiceover và nhịp thuyết trình từ slide'],
  ['image_to_motion', 'Hình ảnh → chuyển động', 'Lên motion plan từ ảnh hoặc mô tả ảnh'],
  ['long_to_short', 'Video dài → Shorts', 'Chọn highlight từ transcript video dài'],
  ['horizontal_to_vertical', 'Ngang → dọc', 'Chuẩn bị crop và safe zone cho Reels'],
  ['podcast_to_video', 'Podcast → video', 'Subtitle, speaker focus và B-roll'],
  ['product_ad', 'Ảnh sản phẩm → quảng cáo', 'Video bán hàng có hook và CTA'],
];

export default function VideoWorkflowsPage() {
  const [workflow, setWorkflow] = useState('text_to_video');
  const [input, setInput] = useState('');
  const [instructions, setInstructions] = useState('');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [duration, setDuration] = useState(45);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const selected = WORKFLOWS.find(item => item[0] === workflow) || WORKFLOWS[0];

  const generate = async () => {
    if (input.trim().length < 10) {
      setMessage('Hãy nhập nội dung hoặc mô tả dài hơn 10 ký tự.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch('/api/ai/content-to-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflow, input, instructions, aspectRatio, duration }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không thể tạo storyboard.');
      setResult(data);
      setMessage('Đã tạo storyboard. Hãy review trước khi lưu hoặc chỉnh video.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const saveProject = async () => {
    if (!result?.brief) return;
    setSaving(true);
    try {
      const response = await fetch('/api/video/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `${selected[1]} · ${result.brief.title || 'Project mới'}`, settings: { ratio: aspectRatio }, brief: result.brief }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Không thể lưu project.');
      setMessage('Đã lưu project. Bạn có thể mở Video Studio để chỉnh tiếp.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl animate-fadeIn space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <Link href="/video-studio" className="inline-flex items-center gap-1 text-xs text-primary-300 mb-4"><ArrowRight size={14} className="rotate-180" /> Video Studio</Link>
          <p className="eyebrow">Content to video</p>
          <h1 className="page-title mt-2">Tạo video từ nội dung</h1>
          <p className="page-subtitle mt-2 max-w-2xl">Chọn đúng quy trình, đưa nội dung vào, để AI tạo hook, storyboard, caption và kế hoạch edit.</p>
        </div>
        <Link href="/video-studio" className="btn-secondary"><Film size={15} /> Mở Video Studio</Link>
      </header>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {WORKFLOWS.map(([value, label, hint]) => <button type="button" key={value} onClick={() => { setWorkflow(value); setResult(null); }} className={`text-left card min-h-[116px] transition ${workflow === value ? 'border-primary-500 bg-primary-500/10' : 'hover:border-dark-600'}`} aria-pressed={workflow === value}><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${workflow === value ? 'bg-primary-400' : 'bg-dark-600'}`} /><h2 className="text-sm font-semibold text-white">{label}</h2></div><p className="text-xs text-dark-400 leading-5 mt-3">{hint}</p></button>)}
      </section>

      <section className="card border-violet-800/30">
        <div className="flex items-start gap-3"><div className="brand-mark text-violet-300 border-violet-700/50"><Wand2 size={17} /></div><div><p className="eyebrow text-violet-300">Workflow đang chọn</p><h2 className="text-xl font-semibold text-white mt-1">{selected[1]}</h2><p className="text-xs text-dark-400 mt-1">{selected[2]}</p></div></div>
        <label className="field-label block mt-5" htmlFor="content-to-video-input">Nội dung đầu vào</label>
        <textarea id="content-to-video-input" className="textarea-field w-full mt-2 min-h-44" value={input} onChange={event => setInput(event.target.value)} placeholder={workflow === 'long_to_short' ? '[00:00:05] Mở đầu transcript...\n[00:01:12] Ý chính cần giữ...' : 'Dán văn bản, bài viết, kịch bản, mô tả ảnh hoặc thông tin sản phẩm...'} />
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.5fr] mt-3"><label className="block"><span className="field-label">Tỉ lệ</span><select className="select-field w-full mt-2" value={aspectRatio} onChange={event => setAspectRatio(event.target.value)}><option value="9:16">9:16 · Reels/Shorts</option><option value="1:1">1:1 · Facebook/Instagram</option><option value="16:9">16:9 · YouTube</option></select></label><label className="block"><span className="field-label">Thời lượng</span><select className="select-field w-full mt-2" value={duration} onChange={event => setDuration(Number(event.target.value))}><option value={30}>30 giây</option><option value={45}>45 giây</option><option value={60}>60 giây</option><option value={90}>90 giây</option></select></label><label className="block"><span className="field-label">Yêu cầu thêm</span><input className="input-field w-full mt-2" value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Ví dụ: giọng chuyên gia, tối giản, ưu tiên CTA" /></label></div>
        <button type="button" className="btn-primary mt-5" onClick={generate} disabled={loading}>{loading ? <><Loader2 size={15} className="animate-spin" /> Đang tạo...</> : <><Sparkles size={15} /> Tạo storyboard bằng AI</>}</button>
      </section>

      {message && <div className="notice" role="status" aria-live="polite">{message}</div>}

      {result?.brief && <section className="space-y-4">
        <div className="card border-emerald-800/30"><div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"><div><p className="eyebrow text-emerald-300">Storyboard ready</p><h2 className="text-xl font-semibold text-white mt-1">{result.brief.title || selected[1]}</h2><p className="text-sm text-dark-300 mt-2">{result.brief.hook}</p></div><div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={saveProject} disabled={saving}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Lưu project</button><Link href="/video-studio" className="btn-primary">Chỉnh trong Studio <ArrowRight size={15} /></Link></div></div><p className="text-xs text-primary-300 mt-4">Bước tiếp theo: {result.nextStep}</p></div>
        <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]"><section className="card"><div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Scene plan</p><h2 className="text-lg font-semibold text-white mt-1">{result.brief.scenes?.length || 0} phân cảnh</h2></div><span className="badge">{aspectRatio}</span></div><div className="space-y-3 mt-5">{(result.brief.scenes || []).map(scene => <article className="soft-panel" key={`${scene.order}-${scene.visual}`}><div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold text-primary-300">Cảnh {scene.order}</span><span className="text-xs text-dark-500">{scene.durationSeconds}s</span></div><p className="text-sm text-white mt-2">{scene.visual}</p>{scene.voiceover && <p className="text-xs text-dark-400 leading-5 mt-2">Voiceover: {scene.voiceover}</p>}{scene.onScreenText && <p className="text-xs text-violet-300 mt-2">On-screen: {scene.onScreenText}</p>}</article>)}</div></section><aside className="space-y-4"><section className="card"><p className="eyebrow">Publishing copy</p><p className="text-sm text-white mt-3 whitespace-pre-wrap">{result.brief.caption}</p><p className="text-xs text-primary-300 mt-4">{(result.brief.hashtags || []).join(' ')}</p></section><section className="card"><p className="eyebrow">Edit plan</p><div className="space-y-2 mt-3 text-xs text-dark-300"><p>Silence removal: {result.brief.editPlan?.removeSilence ? 'Bật' : 'Tắt'}</p><p>Subtitle: {result.brief.editPlan?.subtitleStyle || 'high-contrast'}</p><p>Nhạc: {result.brief.editPlan?.musicMood || 'Chưa chọn'}</p><p>Transition: {result.brief.editPlan?.transition || 'cut'}</p></div></section></aside></div>
      </section>}
    </div>
  );
}
