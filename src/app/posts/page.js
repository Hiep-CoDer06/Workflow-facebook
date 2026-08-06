'use client';
import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useToast } from '@/components/ToastProvider';

export default function PostsPage() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: 'all', platform: 'all', search: '' });
  const [publishing, setPublishing] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [history, setHistory] = useState(null);
  const [approvalSaving, setApprovalSaving] = useState(null);
  const [selected, setSelected] = useState([]);
  const [role, setRole] = useState('owner');
  const [bulkBusy, setBulkBusy] = useState(false);
  const { toast } = useToast();

  const fetchPosts = useCallback(async () => {
    try {
      const params = new URLSearchParams(filters);
      const res = await fetch(`/api/posts?${params}`);
      const data = await res.json();
      setPosts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchPosts(); fetch('/api/workspace/me').then(response => response.json()).then(data => setRole(data.role || 'owner')).catch(() => {}); }, [fetchPosts]);

  const toggleSelected = id => setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const runBulk = async action => {
    if (!selected.length) return;
    setBulkBusy(true);
    try {
      const scheduledAt = action === 'schedule' ? window.prompt('Nhập ISO time tương lai, ví dụ 2026-08-01T20:00:00+07:00') : undefined;
      if (action === 'schedule' && !scheduledAt) return;
      const response = await fetch('/api/posts/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: selected, action, scheduledAt }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Bulk action failed.');
      toast(`Đã xử lý ${data.processed || 0} bài.`, 'success');
      setSelected([]); fetchPosts();
    } catch (error) { toast(error.message, 'error'); } finally { setBulkBusy(false); }
  };

  const handlePublish = async (post) => {
    setPublishing(post.id);
    try {
      const res = await fetch('/api/facebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: post.id,
          content: post.content,
          mediaUrl: post.media_url,
          mediaType: post.media_type,
          driveFileId: post.drive_file_id,
        }),
      });
      const data = await res.json();
      if (data.error) {
        toast('Lỗi đăng bài: ' + data.error, 'error');
      } else {
        toast('Đăng bài thành công!', 'success');
        fetchPosts();
      }
    } catch (err) {
      toast('Lỗi: ' + err.message, 'error');
    } finally {
      setPublishing(null);
    }
  };

  const handleDelete = async (id) => {
    try {
      await fetch(`/api/posts/${id}`, { method: 'DELETE' });
      setDeleteConfirm(null);
      fetchPosts();
    } catch (err) {
      toast('Lỗi xóa: ' + err.message, 'error');
    }
  };

  const handleApproval = async (post, approval_status) => {
    setApprovalSaving(post.id);
    try {
      const res = await fetch(`/api/posts/${post.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approval_status }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Không thể cập nhật duyệt bài');
      setPosts(current => current.map(item => item.id === post.id ? data : item));
      toast('Đã cập nhật trạng thái duyệt.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setApprovalSaving(null);
    }
  };

  const openHistory = async (postId) => {
    if (history?.postId === postId) {
      setHistory(null);
      return;
    }
    try {
      const res = await fetch(`/api/posts/${postId}/versions`);
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Không thể tải lịch sử');
      setHistory({ postId, ...data });
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  const statusBadge = (status) => {
    const map = { draft: 'badge-draft', scheduled: 'badge-scheduled', publishing: 'badge-generating', published: 'badge-published', failed: 'badge-failed' };
    const labels = { draft: 'Nháp', scheduled: 'Lên lịch', publishing: 'Đang đăng', published: 'Đã đăng', failed: 'Lỗi' };
    return <span className={`badge ${map[status] || 'badge-draft'}`}>{labels[status] || status}</span>;
  };

  const approvalBadge = (status) => {
    const map = {
      draft: ['Bản nháp', 'bg-dark-800 text-dark-400'],
      review: ['Chờ duyệt', 'bg-amber-900/40 text-amber-300'],
      approved: ['Đã duyệt', 'bg-emerald-900/40 text-emerald-300'],
      rejected: ['Cần sửa', 'bg-red-900/40 text-red-300'],
    };
    const [label, style] = map[status || 'draft'] || map.draft;
    return <span className={`badge ${style}`}>{label}</span>;
  };

  return (
    <div className="max-w-6xl animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Quản lý bài đăng</h1>
          <p className="page-subtitle">{posts.length} bài viết trong workspace.</p>
        </div>
        <Link href="/create" className="btn-primary">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Tạo bài mới
        </Link>
      </div>

      <div className="card mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Tìm kiếm bài viết..."
            className="input-field flex-1 min-w-0"
            value={filters.search}
            onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
            aria-label="Tìm kiếm bài viết"
          />
          <select
            className="select-field"
            value={filters.status}
            onChange={(e) => setFilters(f => ({ ...f, status: e.target.value }))}
            aria-label="Lọc theo trạng thái"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="draft">Nháp</option>
            <option value="scheduled">Lên lịch</option>
            <option value="published">Đã đăng</option>
            <option value="failed">Lỗi</option>
          </select>
          <select
            className="select-field"
            value={filters.platform}
            onChange={(e) => setFilters(f => ({ ...f, platform: e.target.value }))}
            aria-label="Lọc theo nền tảng"
          >
            <option value="all">Tất cả nền tảng</option>
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
            <option value="tiktok">TikTok</option>
          </select>
        </div>
      </div>

      {selected.length > 0 && <div className="card mb-5 border-primary-700/50 bg-primary-900/10 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Bulk actions"><span className="text-sm text-primary-200 mr-auto">Đã chọn {selected.length} bài</span>{(role === 'owner' || role === 'editor') && <><button className="btn-secondary text-xs" onClick={() => runBulk('approve')} disabled={bulkBusy}>Duyệt hàng loạt</button><button className="btn-secondary text-xs" onClick={() => runBulk('schedule')} disabled={bulkBusy}>Lên lịch hàng loạt</button><button className="btn-danger text-xs" onClick={() => runBulk('delete')} disabled={bulkBusy}>Xóa hàng loạt</button></>}</div>}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton-card">
              <div className="flex gap-2 mb-3">
                <div className="skeleton h-5 w-16 rounded-full" />
                <div className="skeleton h-5 w-12 rounded-full" />
              </div>
              <div className="skeleton-text w-3/4" />
              <div className="skeleton-text w-1/2 mt-2" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <svg className="w-12 h-12 text-dark-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
            </svg>
            <p className="empty-state-title">Chưa có bài viết nào</p>
            <Link href="/create" className="text-primary-400 hover:text-primary-300 text-sm mt-2">
              Tạo bài viết đầu tiên
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <div key={post.id} className="card hover:border-dark-700 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <label className="inline-flex items-center gap-2 text-xs text-dark-500 mb-2"><input type="checkbox" checked={selected.includes(post.id)} onChange={() => toggleSelected(post.id)} aria-label={`Chọn bài ${post.id}`} /> Chọn</label>
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    {statusBadge(post.status)}
                    {post.ai_generated === 1 && (
                      <span className="badge bg-violet-900/40 text-violet-400">AI</span>
                    )}
                    {approvalBadge(post.approval_status)}
                    <span className="badge bg-dark-800 text-dark-400">{post.platform}</span>
                    {post.media_type !== 'none' && (
                      <span className="badge bg-dark-800 text-dark-400">
                        {post.media_type === 'video' ? 'Video' : 'Ảnh'}
                      </span>
                    )}
                  </div>

                  {post.title && (
                    <h3 className="text-sm font-semibold text-dark-50 mb-1">{post.title}</h3>
                  )}
                  <p className="text-sm text-dark-300 line-clamp-2 whitespace-pre-wrap">
                    {post.content}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] text-dark-500">
                    <span>Tạo: {post.created_at}</span>
                    {post.scheduled_at && <span>Lịch: {post.scheduled_at}</span>}
                    {post.published_at && <span>Đăng: {post.published_at}</span>}
                    {post.retry_count > 0 && <span>Retry: {post.retry_count}/3</span>}
                  </div>
                  {post.last_error && <p className="text-xs text-red-300/90 mt-2 line-clamp-2">Lỗi gần nhất: {post.last_error}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    className="select-field text-xs py-1.5 px-2"
                    value={post.approval_status || 'draft'}
                    disabled={approvalSaving === post.id}
                    onChange={event => handleApproval(post, event.target.value)}
                    aria-label="Trạng thái duyệt"
                  >
                    <option value="draft">Bản nháp</option>
                    <option value="review">Chờ duyệt</option>
                    <option value="approved">Đã duyệt</option>
                    <option value="rejected">Cần sửa</option>
                  </select>
                  <button onClick={() => openHistory(post.id)} className="btn-secondary text-xs px-2.5 py-1.5">Lịch sử</button>
                  {(post.status === 'draft' || post.status === 'failed') && (role === 'owner' || role === 'editor') && (
                    <button
                      onClick={() => handlePublish(post)}
                      disabled={publishing === post.id}
                      className="btn-success text-xs px-3 py-1.5"
                    >
                      {publishing === post.id ? (
                        <div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                        </svg>
                      )}
                      Đăng
                    </button>
                  )}
                  {(role === 'owner' || role === 'editor') && <button
                    onClick={() => setDeleteConfirm(post.id)}
                    className="p-1.5 text-dark-500 hover:text-red-400 transition-colors"
                    aria-label="Xóa bài viết"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>}
                </div>
              </div>

              {history?.postId === post.id && (
                <div className="mt-4 pt-4 border-t border-dark-800">
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <p className="section-label mb-2">Phiên bản nội dung</p>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {(history.versions || []).map(version => (
                          <div key={version.id} className="soft-panel">
                            <div className="flex items-center justify-between gap-2"><span className="text-xs text-dark-300">{version.reason}</span><span className="text-[10px] text-dark-500">{version.created_at}</span></div>
                            <p className="text-xs text-dark-500 line-clamp-2 mt-1">{version.content}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="section-label mb-2">Lần thử đăng</p>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {(history.attempts || []).map(attempt => (
                          <div key={attempt.id} className="soft-panel">
                            <div className="flex items-center justify-between gap-2"><span className={`badge ${attempt.status === 'success' ? 'bg-emerald-900/40 text-emerald-300' : attempt.status === 'failed' ? 'bg-red-900/40 text-red-300' : 'bg-primary-900/40 text-primary-300'}`}>{attempt.status}</span><span className="text-[10px] text-dark-500">{attempt.started_at}</span></div>
                            {attempt.error && <p className="text-xs text-red-300 mt-1 line-clamp-2">{attempt.error}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {deleteConfirm === post.id && (
                <div className="mt-3 pt-3 border-t border-dark-800 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <p className="text-sm text-dark-400 flex-1">Xác nhận xóa bài viết này?</p>
                  <div className="flex gap-2">
                    <button onClick={() => handleDelete(post.id)} className="btn-danger text-xs px-3 py-1.5">Xóa</button>
                    <button onClick={() => setDeleteConfirm(null)} className="btn-secondary text-xs px-3 py-1.5">Hủy</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
