'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Edit3, RefreshCw } from 'lucide-react';

export default function MediaPage() {
  const [files, setFiles] = useState([]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/drive');
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể tải media');
      setFiles(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const visibleFiles = useMemo(() => files.filter(file => {
    const matchesQuery = !query.trim() || file.name.toLowerCase().includes(query.trim().toLowerCase());
    const matchesType = type === 'all' || (type === 'image' && file.isImage) || (type === 'video' && file.isVideo);
    return matchesQuery && matchesType;
  }), [files, query, type]);

  const formatSize = bytes => {
    if (!bytes) return '-';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  };

  return (
    <div className="max-w-7xl animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Thư viện media</h1>
          <p className="page-subtitle">Duyệt và chọn ảnh/video dùng cho bài đăng Facebook.</p>
        </div>
        <div className="flex flex-wrap gap-2"><Link href="/video-studio" className="btn-primary"><Edit3 size={15} /> Video Studio</Link><button onClick={loadFiles} className="btn-secondary"><RefreshCw size={15} /> Làm mới</button></div>
      </div>

      <div className="card mb-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <input className="input-field flex-1 min-w-0" placeholder="Tìm theo tên file..." value={query} onChange={event => setQuery(event.target.value)} aria-label="Tìm kiếm media" />
          <select className="select-field" value={type} onChange={event => setType(event.target.value)} aria-label="Lọc loại media">
            <option value="all">Tất cả media</option>
            <option value="image">Chỉ hình ảnh</option>
            <option value="video">Chỉ video</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="skeleton-card !p-3">
              <div className="skeleton aspect-square rounded-lg mb-3" />
              <div className="skeleton-text w-3/4" />
              <div className="skeleton-text w-1/2 mt-2" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="card">
          <div className="empty-state">
            <svg className="w-12 h-12 text-red-400/50 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p className="text-sm text-red-300 mb-3">{error}</p>
            <button onClick={loadFiles} className="btn-primary text-sm">Thử lại</button>
          </div>
        </div>
      ) : visibleFiles.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <svg className="w-12 h-12 text-dark-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a2 2 0 012-2h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 14l2.5-2.5a2 2 0 012.828 0L16 14m-1.5-1.5l1-1a2 2 0 012.828 0L20 13M9 8h.01" />
            </svg>
            <p className="empty-state-title">Không tìm thấy media phù hợp.</p>
            <p className="empty-state-desc">Kiểm tra Google Drive folder hoặc thay đổi bộ lọc.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {visibleFiles.map(file => (
            <div key={file.id} className="card !p-3 hover:border-dark-700 transition-colors group">
              <div className="aspect-square rounded-lg bg-dark-800 overflow-hidden flex items-center justify-center mb-3">
                {file.thumbnail ? (
                  <img src={file.thumbnail} alt={file.name} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
                ) : (
                  <svg className="w-8 h-8 text-dark-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    {file.isVideo ? (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664zM21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    )}
                  </svg>
                )}
              </div>
              <p className="text-sm text-dark-200 font-medium truncate" title={file.name}>{file.name}</p>
              <div className="flex items-center justify-between gap-2 mt-2">
                <span className={`badge ${file.isVideo ? 'bg-violet-900/40 text-violet-300' : 'bg-emerald-900/40 text-emerald-300'}`}>{file.isVideo ? 'Video' : 'Ảnh'}</span>
                <span className="text-[10px] text-dark-500">{formatSize(file.size)}</span>
              </div>
              {file.isVideo && <Link href={`/video-studio?fileId=${encodeURIComponent(file.id)}`} className="btn-secondary w-full justify-center text-xs mt-3"><Edit3 size={13} /> Chỉnh video</Link>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
