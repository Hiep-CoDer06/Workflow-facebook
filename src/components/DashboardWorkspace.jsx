'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  FilePlus2,
  FolderKanban,
  HardDrive,
  LayoutGrid,
  List,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Upload,
  Video,
  Wand2,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

const PROJECT_STATUSES = {
  draft: { label: 'Bản nháp', className: 'project-status-draft' },
  ready: { label: 'Sẵn sàng', className: 'project-status-ready' },
  exported: { label: 'Đã xuất', className: 'project-status-exported' },
};

async function readResponse(response, fallback) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || fallback);
  return payload;
}

function formatProjectDate(value) {
  if (!value) return 'Vừa cập nhật';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

function projectStatus(status) {
  const current = PROJECT_STATUSES[status] || PROJECT_STATUSES.draft;
  return <span className={`project-status ${current.className}`}>{current.label}</span>;
}

export default function DashboardWorkspace() {
  const { toast } = useToast();
  const [stats, setStats] = useState({});
  const [posts, setPosts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [health, setHealth] = useState(null);
  const [facebook, setFacebook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState('grid');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [statsResponse, postsResponse, healthResponse, facebookResponse, projectsResponse] = await Promise.all([
        fetch('/api/posts?stats=true'),
        fetch('/api/posts'),
        fetch('/api/health'),
        fetch('/api/facebook'),
        fetch('/api/video/projects'),
      ]);
      const [statsData, postsData, healthData, facebookData, projectsData] = await Promise.all([
        readResponse(statsResponse, 'Không thể tải thống kê.'),
        readResponse(postsResponse, 'Không thể tải bài đăng.'),
        readResponse(healthResponse, 'Không thể tải trạng thái hệ thống.'),
        readResponse(facebookResponse, 'Không thể tải kết nối Facebook.'),
        readResponse(projectsResponse, 'Không thể tải dự án video.'),
      ]);
      setStats(statsData || {});
      setPosts(Array.isArray(postsData) ? postsData : []);
      setHealth(healthData || null);
      setFacebook(facebookData || null);
      setProjects(Array.isArray(projectsData?.projects) ? projectsData.projects : []);
    } catch (error) {
      toast(error.message || 'Không thể tải workspace. Hãy thử lại.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadWorkspace(); }, [loadWorkspace]);

  const runScheduler = async () => {
    setRunning(true);
    try {
      const response = await fetch('/api/scheduler', { method: 'POST' });
      const data = await readResponse(response, 'Không thể chạy hàng đợi.');
      setLastRun(data);
      toast(`Đã xử lý ${data.processed || 0} bài trong hàng đợi.`, 'success');
      loadWorkspace();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const due = health?.scheduler?.due || 0;
  const hasSetupIssue = !facebook?.configured;
  const filteredProjects = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('vi');
    if (!keyword) return projects;
    return projects.filter(project => [project.name, project.source_file_name, project.status]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('vi')
      .includes(keyword));
  }, [projects, query]);

  const projectCounts = useMemo(() => ({
    ready: projects.filter(project => project.status === 'ready').length,
    exported: projects.filter(project => project.status === 'exported').length,
  }), [projects]);

  if (loading) {
    return <div className="video-dashboard" aria-busy="true"><div className="dashboard-skeleton-title" /><div className="dashboard-skeleton-stats">{Array.from({ length: 4 }).map((_, index) => <div className="skeleton-card" key={index} />)}</div><div className="dashboard-skeleton-projects"><div className="skeleton-card" /><div className="skeleton-card" /></div></div>;
  }

  const metricCards = [
    { label: 'Tổng dự án', value: projects.length, hint: `${projectCounts.ready} dự án sẵn sàng`, icon: FolderKanban, tone: 'teal' },
    { label: 'Video đã xuất', value: projectCounts.exported, hint: 'Từ Video Studio', icon: Video, tone: 'violet' },
    { label: 'Bài chờ lịch', value: stats.scheduled || 0, hint: due > 0 ? `${due} bài đã đến hạn` : 'Chưa có bài đến hạn', icon: CalendarClock, tone: 'amber' },
    { label: 'Facebook Page', value: hasSetupIssue ? '—' : 'OK', hint: hasSetupIssue ? 'Cần kết nối' : 'Đang hoạt động', icon: CheckCircle2, tone: hasSetupIssue ? 'rose' : 'green' },
  ];

  return (
    <div className="video-dashboard animate-fadeIn">
      <header className="video-dashboard-header">
        <div>
          <p className="video-dashboard-kicker">WANGHIE · AI VIDEO WORKSPACE</p>
          <h1>Chào mừng bạn trở lại</h1>
          <p>Quản lý dự án video, xuất bản Facebook và tự động hóa nội dung từ một nơi.</p>
        </div>
        <div className="video-dashboard-actions">
          <button type="button" className="btn-secondary text-sm" onClick={loadWorkspace} aria-label="Làm mới dữ liệu dashboard"><RefreshCw size={15} /> Làm mới</button>
          <Link href="/video-workflows" className="btn-primary text-sm"><FilePlus2 size={16} /> Dự án mới</Link>
        </div>
      </header>

      {hasSetupIssue && <div className="dashboard-connection-notice" role="status">
        <div className="dashboard-connection-icon"><Settings2 size={18} /></div>
        <div><strong>Hoàn tất kết nối Facebook trước khi xuất bản</strong><p>Bạn vẫn có thể tạo và chỉnh sửa video; chỉ thao tác đăng bài sẽ được mở sau khi kết nối Fanpage.</p></div>
        <Link href="/onboarding">Thiết lập <ArrowRight size={15} /></Link>
      </div>}

      <section className="video-dashboard-stats" aria-label="Tổng quan workspace">
        {metricCards.map(({ label, value, hint, icon: Icon, tone }) => <article className={`video-metric-card video-metric-${tone}`} key={label}>
          <span className="video-metric-icon"><Icon size={18} /></span>
          <p>{label}</p>
          <strong>{value}</strong>
          <small>{hint}</small>
        </article>)}
      </section>

      <section className="video-projects-panel" aria-labelledby="recent-projects-title">
        <div className="video-projects-toolbar">
          <div>
            <p className="video-dashboard-kicker">VIDEO WORKSPACE</p>
            <h2 id="recent-projects-title">Dự án gần đây</h2>
          </div>
          <div className="video-projects-controls">
            <label className="project-search"><Search size={16} /><span className="sr-only">Tìm dự án</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm dự án…" /></label>
            <div className="project-view-toggle" aria-label="Chế độ hiển thị">
              <button type="button" onClick={() => setView('grid')} className={view === 'grid' ? 'is-active' : ''} aria-label="Hiển thị dạng lưới" aria-pressed={view === 'grid'}><LayoutGrid size={16} /></button>
              <button type="button" onClick={() => setView('list')} className={view === 'list' ? 'is-active' : ''} aria-label="Hiển thị dạng danh sách" aria-pressed={view === 'list'}><List size={16} /></button>
            </div>
          </div>
        </div>

        {filteredProjects.length === 0 ? <div className="video-project-empty">
          <div><Video size={29} /></div>
          <h3>{projects.length ? 'Không tìm thấy dự án phù hợp' : 'Chưa có dự án video'}</h3>
          <p>{projects.length ? 'Thử thay đổi từ khóa tìm kiếm của bạn.' : 'Bắt đầu từ nội dung, template hoặc tải video lên để chỉnh sửa.'}</p>
          {!projects.length && <div><Link href="/video-workflows" className="btn-primary text-sm"><Wand2 size={15} /> Tạo từ nội dung</Link><Link href="/video-studio" className="btn-secondary text-sm"><Upload size={15} /> Tải video lên</Link></div>}
        </div> : <div className={`video-project-grid ${view === 'list' ? 'is-list' : ''}`}>
          {filteredProjects.slice(0, 8).map(project => <article className="video-project-card" key={project.id}>
            <div className="video-project-preview">
              <Video size={28} strokeWidth={1.5} />
              {projectStatus(project.status)}
            </div>
            <div className="video-project-body">
              <h3>{project.name || 'Dự án chưa đặt tên'}</h3>
              <p>{project.source_file_name || `${project.settings?.ratio || '9:16'} · Video Studio`}</p>
              <div className="video-project-footer"><span>{formatProjectDate(project.updated_at || project.created_at)}</span><Link href={`/video-studio?projectId=${encodeURIComponent(project.id)}`}>Mở studio <ArrowRight size={14} /></Link></div>
            </div>
          </article>)}
        </div>}
      </section>

      <section className="video-dashboard-bottom-grid">
        <article className="video-quickstart-card">
          <div className="video-section-heading"><div><p className="video-dashboard-kicker">BẮT ĐẦU NHANH</p><h2>Tạo video theo cách bạn muốn</h2></div><Sparkles size={19} /></div>
          <div className="video-quickstart-actions">
            <Link href="/video-workflows"><span className="quickstart-icon"><Wand2 size={17} /></span><span><strong>Nội dung → Video</strong><small>Tạo brief và storyboard bằng AI</small></span><ArrowRight size={15} /></Link>
            <Link href="/video-studio"><span className="quickstart-icon"><Upload size={17} /></span><span><strong>Chỉnh sửa video</strong><small>Tải video, cắt và tạo caption</small></span><ArrowRight size={15} /></Link>
            <Link href="/video-templates"><span className="quickstart-icon"><HardDrive size={17} /></span><span><strong>Dùng template</strong><small>Áp dụng brand và tỷ lệ phù hợp</small></span><ArrowRight size={15} /></Link>
          </div>
        </article>

        <article className="video-publish-card">
          <div className="video-section-heading"><div><p className="video-dashboard-kicker">XUẤT BẢN</p><h2>Hàng đợi Facebook</h2></div><span className={`publish-health ${hasSetupIssue ? 'is-warning' : 'is-ready'}`}><CircleDot size={13} /> {hasSetupIssue ? 'Cần kết nối' : 'Sẵn sàng'}</span></div>
          <div className="video-publish-metrics"><div><strong>{due}</strong><span>Bài đến hạn</span></div><div><strong>{stats.review || 0}</strong><span>Đang chờ duyệt</span></div></div>
          <div className="video-publish-actions"><button type="button" className="btn-primary text-sm" onClick={runScheduler} disabled={running || due === 0 || hasSetupIssue}>{running ? <><Loader2 size={15} className="animate-spin" /> Đang xử lý</> : <><Play size={15} /> Chạy hàng đợi</>}</button><Link href="/video-publish" className="btn-secondary text-sm">Mở Publish Center</Link></div>
          {lastRun && <p className="video-publish-result">Đợt chạy gần nhất: đã xử lý {lastRun.processed || 0} bài, còn {lastRun.remaining || 0} bài.</p>}
        </article>
      </section>

      {posts.length > 0 && <p className="video-dashboard-footnote">Workspace hiện có {posts.length} bài Facebook. Các chỉ số hiển thị ở đây lấy từ dữ liệu thật của workspace, không dùng số liệu mẫu.</p>}
    </div>
  );
}
