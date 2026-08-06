'use client';
import { useState, useEffect } from 'react';

export default function MediaBrowser({ onSelect, selected }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchFiles();
  }, []);

  const fetchFiles = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/drive');
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setFiles(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      setError('Không thể kết nối Google Drive');
    } finally {
      setLoading(false);
    }
  };

  const formatSize = (bytes) => {
    if (!bytes) return '—';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
        <span className="ml-2 text-sm text-dark-400">Đang tải từ Drive...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-6">
        <p className="text-sm text-red-400 mb-2">{error}</p>
        <button onClick={fetchFiles} className="text-xs text-primary-400 hover:text-primary-300">Thử lại</button>
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="text-center py-6">
        <svg className="w-10 h-10 text-dark-700 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <p className="text-sm text-dark-500">Không có media trong Drive folder</p>
        <button onClick={fetchFiles} className="text-xs text-primary-400 hover:text-primary-300 mt-1">Tải lại</button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs text-dark-400">{files.length} file media</p>
        <button onClick={fetchFiles} className="text-xs text-primary-400 hover:text-primary-300">Tải lại</button>
      </div>
      <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
        {files.map((file) => (
          <button
            key={file.id}
            onClick={() => onSelect(file)}
            className={`relative group p-2 rounded-lg border transition-all text-left ${
              selected?.id === file.id
                ? 'border-primary-500 bg-primary-900/20'
                : 'border-dark-700 hover:border-dark-600 bg-dark-800'
            }`}
          >
            {/* Thumbnail */}
            <div className="w-full h-20 rounded bg-dark-700 mb-2 overflow-hidden flex items-center justify-center">
              {file.thumbnail ? (
                <img src={file.thumbnail} alt={file.name} className="w-full h-full object-cover" />
              ) : file.isVideo ? (
                <svg className="w-8 h-8 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : (
                <svg className="w-8 h-8 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              )}
            </div>

            {/* File info */}
            <p className="text-[11px] text-dark-300 truncate font-medium">{file.name}</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`badge text-[10px] ${file.isVideo ? 'bg-violet-900/50 text-violet-400' : 'bg-emerald-900/50 text-emerald-400'}`}>
                {file.isVideo ? 'Video' : 'Ảnh'}
              </span>
              <span className="text-[10px] text-dark-500">{formatSize(file.size)}</span>
            </div>

            {/* Selected indicator */}
            {selected?.id === file.id && (
              <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
