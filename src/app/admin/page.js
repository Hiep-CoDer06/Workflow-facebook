'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart3, CreditCard, FileText, Film, LockKeyhole, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import AccountAdminPanel from '@/components/AccountAdminPanel';

function Metric({ icon, label, value }) {
  return <div className="stat-readout"><div className="flex items-center gap-2 text-primary-300">{icon}<span className="stat-readout-label">{label}</span></div><p className="stat-readout-value mt-2">{value}</p></div>;
}

function SectionTitle({ icon, title }) {
  return <div className="flex items-center gap-2 text-primary-300">{icon}<h2 className="text-base font-semibold text-white">{title}</h2></div>;
}

export default function AdminPage() {
  const [data, setData] = useState(null);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/overview', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) { router.replace('/forbidden'); return; }
        throw new Error(result.error || 'Không thể tải Admin Console.');
      }
      setData(result);
    } catch (error) {
      setMessage(error.message || 'Không thể tải Admin Console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const revokeWorkspaceMember = async email => {
    if (!data || !window.confirm(`Thu hồi quyền workspace của ${email}?`)) return;
    try {
      const members = data.users.filter(user => user.email !== email);
      const response = await fetch('/api/team', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ members }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể thu hồi quyền workspace.');
      setMessage(`Đã thu hồi quyền workspace của ${email}.`);
      await load();
    } catch (error) {
      setMessage(error.message || 'Không thể thu hồi quyền workspace.');
    }
  };

  return (
    <div className="max-w-7xl animate-fadeIn space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow">Owner / administration</p><h1 className="page-title mt-2">Admin Console</h1><p className="page-subtitle mt-2">Quản lý workspace, usage, template, queue và các cảnh báo vận hành.</p></div>
        <button type="button" className="btn-secondary" onClick={load} disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Làm mới</button>
      </header>

      {message && <div className="notice" role="status">{message}</div>}
      {loading && !data ? <div className="card text-sm text-dark-400">Đang tải dữ liệu quản trị...</div> : data && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={<Users size={17} />} label="Users workspace" value={data.users.length} />
          <Metric icon={<Film size={17} />} label="Videos today" value={data.usage.videosToday || 0} />
          <Metric icon={<BarChart3 size={17} />} label="Published today" value={data.usage.publishedToday || 0} />
          <Metric icon={<CreditCard size={17} />} label="Current plan" value={data.subscription.plan?.name || data.subscription.planId} />
        </section>

        <AccountAdminPanel />

        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <section className="card">
            <SectionTitle icon={<Users size={17} />} title="Thành viên workspace" />
            <div className="mt-4 space-y-3">
              {data.users.map(user => <div className="soft-panel flex items-center gap-3" key={user.email}>
                <div className="brand-mark h-9 w-9 shrink-0">{user.email.slice(0, 1).toUpperCase()}</div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm text-white">{user.name || user.email}</p><p className="truncate text-xs text-dark-500">{user.email}</p></div>
                <span className="badge">{user.role}</span>
                {user.role !== 'owner' && <button type="button" className="icon-button text-red-300" onClick={() => revokeWorkspaceMember(user.email)} aria-label={`Thu hồi quyền ${user.email}`}><LockKeyhole size={15} /></button>}
              </div>)}
            </div>
            <p className="mt-4 text-[11px] text-dark-500">Danh sách này là thành viên của workspace hiện tại, không phải danh sách tài khoản đăng ký. Tài khoản nền tảng chỉ hiển thị với Platform Admin ở phần phía trên.</p>
          </section>

          <section className="card">
            <SectionTitle icon={<CreditCard size={17} />} title="Gói dịch vụ & chi phí" />
            <div className="mt-4 grid grid-cols-2 gap-3"><Metric label="Posts" value={data.usage.total || 0} /><Metric label="AI calls" value={data.usage.ai_generated || 0} /></div>
            <div className="soft-panel mt-4 text-xs text-dark-300"><p>Plan: <strong className="text-white">{data.subscription.plan?.name}</strong></p><p className="mt-2">Checkout: {data.subscription.checkoutConfigured ? 'Đã cấu hình' : 'Chưa cấu hình'}</p><p className="mt-2 text-dark-500">{data.subscription.revenue.message} {data.subscription.aiCost.message}</p></div>
            <Link href="/billing" className="btn-secondary mt-4 text-xs">Mở Billing</Link>
          </section>
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          <section className="card">
            <SectionTitle icon={<Film size={17} />} title="Render queue & lỗi xử lý" />
            <div className="mt-4 flex flex-wrap gap-2">{Object.entries(data.renderQueue.byStatus).map(([status, count]) => <span className="badge" key={status}>{status}: {count}</span>)}</div>
            {data.errors.length ? <div className="mt-4 space-y-2">{data.errors.slice(0, 8).map(error => <div className="rounded-lg border border-red-900/40 bg-red-950/10 p-3" key={`${error.source}-${error.id}`}><p className="text-xs text-red-200">{error.message}</p><p className="mt-1 text-[11px] text-dark-500">{error.source} · {error.updatedAt}</p></div>)}</div> : <div className="empty-state mt-4">Không có lỗi gần đây.</div>}
          </section>

          <section className="card">
            <SectionTitle icon={<FileText size={17} />} title="Template, font & nhạc" />
            <div className="mt-4 grid grid-cols-3 gap-3"><Metric label="Content" value={data.templates.content} /><Metric label="Campaign" value={data.templates.campaign} /><Metric label="Video" value={data.templates.video} /></div>
            <div className="soft-panel mt-4 text-xs text-dark-300">{data.templates.fontAndMusic.message}</div>
            <div className="mt-4 flex flex-wrap gap-2"><Link href="/templates" className="btn-secondary text-xs">Content templates</Link><Link href="/video-templates" className="btn-secondary text-xs">Video templates</Link></div>
          </section>
        </div>

        <section className="card">
          <SectionTitle icon={<ShieldCheck size={17} />} title="Moderation & audit" />
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="soft-panel"><p className="text-xs text-dark-500">Reported content</p><p className="mt-1 text-lg font-semibold text-white">{data.reportedContent.configured ? data.reportedContent.count : 'Chưa bật'}</p><p className="mt-2 text-[11px] text-dark-500">{data.reportedContent.message}</p></div>
            <div className="soft-panel"><p className="text-xs text-dark-500">Audit events</p><p className="mt-1 text-lg font-semibold text-white">{data.audit.length}</p><Link href="/audit" className="mt-2 inline-block text-[11px] text-primary-300">Mở audit log →</Link></div>
            <div className="soft-panel"><p className="text-xs text-dark-500">Processed minutes</p><p className="mt-1 text-lg font-semibold text-white">{data.usage.processedMinutes.configured ? data.usage.processedMinutes.value : 'Chưa bật'}</p><p className="mt-2 text-[11px] text-dark-500">{data.usage.processedMinutes.message}</p></div>
          </div>
        </section>
      </>}
    </div>
  );
}
