'use client';

import { useCallback, useEffect, useState } from 'react';
import AnalyticsRecommendations from '@/components/AnalyticsRecommendations';

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/analytics?days=${days}`);
      setData(await response.json());
    } catch (error) {
      setData({ error: error.message, metrics: {}, topPosts: [] });
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const metrics = data?.metrics || {};
  const cards = [
    ['page_impressions', 'Lượt hiển thị', 'border-l-primary-500'],
    ['page_engaged_users', 'Người đã tương tác', 'border-l-emerald-500'],
    ['page_post_engagements', 'Tương tác bài viết', 'border-l-violet-500'],
  ];
  const top = Math.max(...(data?.topPosts || []).map(post => post.engagement), 1);

  return (
    <div className="max-w-7xl animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-subtitle">Theo dõi nội dung nào đang tạo ra tương tác thật.</p>
        </div>
        <select className="select-field" value={days} onChange={event => setDays(Number(event.target.value))} aria-label="Khung thời gian">
          <option value={7}>7 ngày</option>
          <option value={30}>30 ngày</option>
          <option value={90}>90 ngày</option>
        </select>
      </div>

      <AnalyticsRecommendations />

      {loading ? (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="skeleton-card">
                <div className="skeleton-text w-24" />
                <div className="skeleton h-7 w-20 rounded mt-2" />
              </div>
            ))}
          </div>
          <div className="skeleton-card h-64" />
        </div>
      ) : !data?.configured ? (
        <div className="card">
          <div className="empty-state">
            <svg className="w-12 h-12 text-dark-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 19V5m0 14h16M8 16v-5m4 5V7m4 9v-8" />
            </svg>
            <p className="empty-state-title">Hãy kết nối Facebook để xem Analytics.</p>
            <a href="/settings" className="text-primary-400 text-sm mt-2 inline-block hover:text-primary-300">Mở Settings</a>
          </div>
        </div>
      ) : data?.error ? (
        <div className="card">
          <div className="empty-state">
            <p className="text-sm text-red-300 mb-2">{data.error}</p>
            <p className="text-xs text-dark-500">Analytics cần quyền Page Insights tương ứng và có thể phải được bật riêng trong Meta App Review; quyền này không chặn đăng bài.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid md:grid-cols-3 gap-3 mb-5">
            {cards.map(([key, label, accent]) => (
              <div key={key} className={`stat-readout ${accent}`}>
                <p className="stat-readout-label">{label}</p>
                <p className="stat-readout-value">{Number(metrics[key] || 0).toLocaleString('vi-VN')}</p>
              </div>
            ))}
          </div>
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-dark-50">Bài viết hiệu quả nhất</h2>
              <span className="text-xs text-dark-500">{data.topPosts?.length || 0} bài</span>
            </div>
            {(data.topPosts || []).length === 0 ? (
              <p className="text-sm text-dark-500 py-4">Chưa có dữ liệu bài viết.</p>
            ) : (
              <div className="space-y-4">
                {(data.topPosts || []).map((post, index) => (
                  <div key={post.id} className="grid grid-cols-[28px_minmax(0,1fr)_160px] gap-3 items-center">
                    <span className="text-sm text-dark-500 font-medium">#{index + 1}</span>
                    <div className="min-w-0">
                      <p className="text-sm text-dark-200 truncate">{post.message}</p>
                      <p className="text-[11px] text-dark-500 mt-1">{post.reactions} reactions | {post.comments} comments | {post.shares} shares</p>
                    </div>
                    <div>
                      <div className="h-2 bg-dark-800 rounded-full overflow-hidden">
                        <div className="h-full bg-primary-500 rounded-full transition-all duration-300" style={{ width: `${Math.max(4, (post.engagement / top) * 100)}%` }} />
                      </div>
                      <p className="text-[10px] text-dark-500 text-right mt-1">{post.engagement} tương tác</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
