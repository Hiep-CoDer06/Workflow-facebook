'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';

export default function StatusPage() {
  const [data, setData] = useState(null);
  const load = () => fetch('/api/diagnostics').then(response => response.json()).then(setData).catch(() => setData({ ok: false }));
  useEffect(() => { load(); }, []);
  const checks = [{ label: 'WangHie application', ok: data?.ok }, { label: 'Database', ok: data?.database?.ok }, { label: 'Facebook connection', ok: data?.facebook?.configured }, { label: 'Scheduler', ok: !data?.scheduler?.paused }];
  return <main className="min-h-screen bg-slate-50 text-slate-900 px-6 py-16"><div className="max-w-3xl mx-auto"><div className="flex items-center justify-between"><Link href="/" className="font-bold text-xl">WangHie</Link><button onClick={load} className="inline-flex items-center gap-2 text-sm text-slate-600"><RefreshCw size={15} /> Refresh</button></div><div className="mt-16"><p className="text-xs uppercase tracking-widest text-slate-500">System status</p><h1 className="text-4xl font-bold tracking-tight mt-3">Dịch vụ đang hoạt động</h1><p className="text-slate-600 mt-3">Kiểm tra nhanh các thành phần cốt lõi của workspace.</p></div><div className="grid gap-3 mt-10">{checks.map(item => <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between" key={item.label}><span className="font-medium">{item.label}</span>{item.ok ? <span className="inline-flex items-center gap-2 text-emerald-600 text-sm"><CheckCircle2 size={16} /> Operational</span> : <span className="inline-flex items-center gap-2 text-amber-600 text-sm"><TriangleAlert size={16} /> Needs attention</span>}</div>)}</div><p className="text-xs text-slate-500 mt-6">Checked at: {data?.checkedAt ? new Date(data.checkedAt).toLocaleString('vi-VN') : '—'}</p></div></main>;
}
