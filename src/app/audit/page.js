'use client';

import { Activity, RefreshCw, ShieldCheck } from 'lucide-react';
import { useSWR } from '@/lib/useSWR';

export default function AuditPage() {
  const { data: logs = [], isLoading: loading, mutate: load } = useSWR('/api/audit?limit=100', undefined, { revalidateOnFocus: true, refreshInterval: 30_000 });
  return <div className="max-w-6xl animate-fadeIn"><header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6"><div><p className="eyebrow">Governance / audit</p><h1 className="page-title mt-2">Audit log</h1><p className="page-subtitle">Theo dõi ai đã làm gì trong workspace và thời điểm thực hiện.</p></div><button className="btn-secondary" onClick={() => load()} disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Làm mới</button></header><section className="card"><div className="flex items-center gap-3 mb-5"><div className="brand-mark"><ShieldCheck size={17} /></div><div><h2 className="text-base font-semibold text-white">Hoạt động gần đây</h2><p className="text-xs text-dark-500 mt-1">Dữ liệu được lọc theo workspace hiện tại.</p></div></div>{logs.length ? <div className="divide-y divide-dark-800">{logs.map(log => <article key={log.id} className="flex items-start gap-4 py-4"><div className="mt-0.5 text-primary-300"><Activity size={16} /></div><div className="min-w-0 flex-1"><p className="text-sm text-dark-100">{log.action} <span className="text-dark-500">· {log.entity}{log.entity_id ? ` #${log.entity_id}` : ''}</span></p><p className="text-xs text-dark-500 mt-1">{log.created_at}{log.actor_email ? ` · ${log.actor_email}` : ''}</p>{log.details && <pre className="text-[11px] text-dark-500 mt-2 whitespace-pre-wrap">{log.details}</pre>}</div></article>)}</div> : <div className="empty-state">Chưa có hoạt động nào được ghi lại.</div>}</section></div>;
}

