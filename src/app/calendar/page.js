'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { vi } from 'date-fns/locale';
import { getBrowserTimeZone, localDateTimeToUtc } from '@/lib/time';
import SmartCalendarPanel from '@/components/SmartCalendarPanel';

const STATUS_LABELS = {
  draft: 'Nháp',
  scheduled: 'Đã lên lịch',
  publishing: 'Đang đăng',
  published: 'Đã đăng',
  failed: 'Lỗi',
};

function postDate(post) {
  const source = post.scheduled_at || post.created_at;
  if (!source) return null;
  const parsed = parseISO(source.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export default function CalendarPage() {
  const [month, setMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [message, setMessage] = useState('');
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [draggingId, setDraggingId] = useState(null);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/posts');
      const data = await response.json();
      setPosts(Array.isArray(data) ? data : []);
    } catch {
      setMessage('Không thể tải danh sách bài viết. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  const days = useMemo(() => eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  }), [month]);

  const postsByDay = useMemo(() => posts.reduce((groups, post) => {
    const date = postDate(post);
    if (!date) return groups;
    const key = format(date, 'yyyy-MM-dd');
    groups[key] = groups[key] || [];
    groups[key].push(post);
    return groups;
  }, {}), [posts]);

  const selectedKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedPosts = postsByDay[selectedKey] || [];
  const unscheduledPosts = posts.filter(post => !post.scheduled_at && post.status !== 'published');

  const schedulePost = async (post, targetKey = selectedKey) => {
    setSavingId(post.id);
    setMessage('');
    try {
      const localScheduledAt = `${targetKey}T${scheduleTime}`;
      const scheduledAt = localDateTimeToUtc(localScheduledAt);
      const response = await fetch(`/api/posts/${post.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduled_at: scheduledAt, scheduled_timezone: getBrowserTimeZone(), status: 'scheduled' }),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || 'Không thể lên lịch');
      setPosts(current => current.map(item => item.id === post.id ? data : item));
      setMessage(`Đã lên lịch "${post.title || 'bài viết'}" vào ${format(selectedDate, 'dd/MM')} lúc ${scheduleTime} (${getBrowserTimeZone()}).`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSavingId(null);
    }
  };

  const moveMonth = (direction) => setMonth(current => direction === 'next' ? addMonths(current, 1) : subMonths(current, 1));

  return (
    <div className="max-w-7xl animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Lịch đăng bài</h1>
          <p className="page-subtitle">Theo dõi bài đã lên lịch và sắp xếp hàng đợi nội dung.</p>
        </div>
        <Link href="/create" className="btn-primary">+ Tạo bài mới</Link>
      </div>

      {message && <div className="notice mb-5">{message}</div>}

      <SmartCalendarPanel onSelect={time => { setScheduleTime(time); setMessage(`Đã chọn khung giờ ${time}. Hãy chọn một bài nháp để áp dụng.`); }} />

      <div className="grid xl:grid-cols-[minmax(0,1fr)_320px] gap-5">
        <section className="card">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <button onClick={() => moveMonth('previous')} className="icon-button" aria-label="Tháng trước">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
              </button>
              <button onClick={() => setMonth(new Date())} className="btn-secondary text-xs">Hôm nay</button>
              <button onClick={() => moveMonth('next')} className="icon-button" aria-label="Tháng sau">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
            <h2 className="text-base font-semibold text-dark-50">{format(month, 'MMMM yyyy', { locale: vi })}</h2>
            <button onClick={fetchPosts} className="text-xs text-primary-400 hover:text-primary-300 transition-colors">Làm mới</button>
          </div>

          <div className="grid grid-cols-7 border-l border-t border-dark-800 rounded-lg overflow-hidden">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(day => (
              <div key={day} className="calendar-heading">{day}</div>
            ))}
            {days.map(day => {
              const key = format(day, 'yyyy-MM-dd');
              const dayPosts = postsByDay[key] || [];
              const isSelected = isSameDay(day, selectedDate);
              return (
                <button
                  key={key}
                  onClick={() => setSelectedDate(day)}
                  onDragOver={event => event.preventDefault()}
                  onDrop={() => { const post = unscheduledPosts.find(item => item.id === draggingId); if (post) schedulePost(post, key); }}
                  className={`calendar-cell text-left ${!isSameMonth(day, month) ? 'calendar-cell-muted' : ''} ${isSelected ? 'calendar-cell-selected' : ''}`}
                  aria-label={`${format(day, 'dd/MM/yyyy')}, ${dayPosts.length} bài`}
                >
                  <span className="text-xs font-semibold">{format(day, 'd')}</span>
                  <div className="mt-1.5 space-y-1">
                    {dayPosts.slice(0, 3).map(post => (
                      <div key={post.id} className={`calendar-event status-${post.status}`} title={post.content}>
                        <span className="truncate">{post.title || post.content.slice(0, 22)}</span>
                      </div>
                    ))}
                    {dayPosts.length > 3 && <span className="text-[10px] text-dark-500">+{dayPosts.length - 3}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="space-y-5">
          <section className="card">
            <p className="section-label">Ngày đang chọn</p>
            <h2 className="text-base font-semibold text-dark-50 mt-1">{format(selectedDate, 'EEEE, dd/MM', { locale: vi })}</h2>
            <div className="mt-4 space-y-2">
              {loading ? (
                <div className="space-y-2">
                  <div className="skeleton h-16 rounded-lg" />
                  <div className="skeleton h-16 rounded-lg" />
                </div>
              ) : selectedPosts.length === 0 ? (
                <p className="text-sm text-dark-500 py-2">Chưa có bài nào trong ngày này.</p>
              ) : selectedPosts.map(post => (
                <div key={post.id} className="soft-panel" draggable onDragStart={() => setDraggingId(post.id)} onDragEnd={() => setDraggingId(null)}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`badge status-badge-${post.status}`}>{STATUS_LABELS[post.status] || post.status}</span>
                    <span className="text-[11px] text-dark-500">{postDate(post) ? format(postDate(post), 'HH:mm') : '-'}</span>
                  </div>
                  <p className="text-sm text-dark-200 font-medium line-clamp-2">{post.title || post.content}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-dark-50">Chưa lên lịch</h2>
              <span className="count-pill">{unscheduledPosts.length}</span>
            </div>
            <label className="field-label">Giờ mặc định cho ngày đang chọn</label>
            <input type="time" className="input-field mb-3" value={scheduleTime} onChange={event => setScheduleTime(event.target.value)} />
            <p className="text-[11px] text-dark-500 mb-3">Múi giờ của thiết bị: {getBrowserTimeZone()}</p>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {unscheduledPosts.length === 0 ? <p className="text-sm text-dark-500">Hàng đợi đang trống.</p> : unscheduledPosts.map(post => (
                <div key={post.id} className="soft-panel" draggable onDragStart={() => setDraggingId(post.id)} onDragEnd={() => setDraggingId(null)}>
                  <p className="text-sm text-dark-200 font-medium line-clamp-2">{post.title || post.content}</p>
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <span className="text-[11px] text-dark-500">{STATUS_LABELS[post.status] || post.status}</span>
                    <button onClick={() => schedulePost(post)} disabled={savingId === post.id} className="text-xs text-primary-400 hover:text-primary-300 disabled:opacity-50 transition-colors">
                      {savingId === post.id ? 'Đang lưu...' : 'Lên lịch ngày này'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
