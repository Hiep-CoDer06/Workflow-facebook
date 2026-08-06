'use client';

import { useRef, useState } from 'react';
import { FileVideo, FolderOpen, Sparkles, Upload } from 'lucide-react';

const TASKS = [
  { id: 'auto-edit', label: 'Auto edit', detail: 'Tạo kế hoạch cắt và highlight' },
  { id: 'remove-silence', label: 'Bỏ khoảng lặng', detail: 'Thiết lập trong kế hoạch AI' },
  { id: 'captions', label: 'Tạo phụ đề', detail: 'Chuẩn bị caption trên video' },
  { id: 'short-clips', label: 'Video dài → Shorts', detail: 'Chọn nhiều đoạn đề xuất' },
  { id: 'resize', label: 'Đổi tỷ lệ', detail: 'Tối ưu cho Reels hoặc Shorts' },
];

const RATIOS = [
  { id: '9:16', label: '9:16', detail: 'Reels / Shorts' },
  { id: '16:9', label: '16:9', detail: 'YouTube ngang' },
  { id: '1:1', label: '1:1', detail: 'Bài vuông' },
];

function fileSummary(file) {
  if (!file) return '';
  const megabytes = file.size / 1024 / 1024;
  return `${file.name} · ${megabytes >= 1 ? `${megabytes.toFixed(1)} MB` : `${Math.ceil(file.size / 1024)} KB`}`;
}

export default function VideoIntakePanel({ onSelectFile, onOpenDrive, loadingDrive, ratio, onRatioChange }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [task, setTask] = useState('auto-edit');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const selectFile = candidate => {
    if (!candidate) return;
    if (!String(candidate.type || '').startsWith('video/')) {
      setError('Chọn một tệp video hợp lệ để tiếp tục.');
      return;
    }
    setError('');
    setFile(candidate);
  };

  const continueToStudio = () => {
    if (!file) {
      setError('Chọn video trước khi mở trình chỉnh sửa.');
      return;
    }
    onSelectFile(file, task);
  };

  return (
    <section className="video-intake" aria-labelledby="video-intake-title">
      <div className="video-intake-copy">
        <p className="video-dashboard-kicker">NEW PROJECT</p>
        <h2 id="video-intake-title">Bắt đầu bằng một video</h2>
        <p>Chọn một tệp từ máy hoặc mở video trong Drive. Sau đó WangHie đưa bạn vào đúng công cụ cần dùng.</p>
      </div>

      <div
        className={`video-dropzone ${dragging ? 'is-dragging' : ''}`}
        onDragEnter={event => { event.preventDefault(); setDragging(true); }}
        onDragOver={event => event.preventDefault()}
        onDragLeave={event => { if (event.currentTarget === event.target) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files?.[0]); }}
      >
        <div className="video-dropzone-icon"><Upload size={20} /></div>
        <strong>Kéo video vào đây</strong>
        <span>MP4, MOV, WebM hoặc định dạng video trình duyệt hỗ trợ</span>
        <div className="video-dropzone-actions">
          <button type="button" className="btn-primary text-sm" onClick={() => inputRef.current?.click()}><Upload size={15} /> Chọn video</button>
          <button type="button" className="btn-secondary text-sm" onClick={onOpenDrive} disabled={loadingDrive}><FolderOpen size={15} /> {loadingDrive ? 'Đang tải…' : 'Mở Drive'}</button>
        </div>
        <input ref={inputRef} className="sr-only" type="file" accept="video/*" onChange={event => selectFile(event.target.files?.[0])} />
      </div>

      {file && <div className="video-selected-file"><FileVideo size={17} /><span>{fileSummary(file)}</span><button type="button" onClick={() => { setFile(null); setError(''); }}>Bỏ chọn</button></div>}
      {error && <p className="video-intake-error" role="alert">{error}</p>}

      <fieldset className="video-intake-fieldset">
        <legend>Tác vụ chính</legend>
        <div className="video-task-options">{TASKS.map(item => <label className={task === item.id ? 'is-selected' : ''} key={item.id}><input type="radio" name="video-task" value={item.id} checked={task === item.id} onChange={() => setTask(item.id)} /><span><strong>{item.label}</strong><small>{item.detail}</small></span></label>)}</div>
      </fieldset>

      <fieldset className="video-intake-fieldset">
        <legend>Tỷ lệ khung hình</legend>
        <div className="video-ratio-options">{RATIOS.map(item => <button type="button" className={ratio === item.id ? 'is-selected' : ''} key={item.id} onClick={() => onRatioChange(item.id)} aria-pressed={ratio === item.id}><strong>{item.label}</strong><small>{item.detail}</small></button>)}</div>
      </fieldset>

      <div className="video-intake-footer"><p><Sparkles size={15} /> Bạn có thể thay đổi các lựa chọn này trong Studio.</p><button type="button" className="btn-primary" onClick={continueToStudio}>Mở trình chỉnh sửa</button></div>
    </section>
  );
}
