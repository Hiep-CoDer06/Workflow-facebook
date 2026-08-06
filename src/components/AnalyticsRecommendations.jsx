'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Lightbulb } from 'lucide-react';

export default function AnalyticsRecommendations() {
  const [data, setData] = useState(null);
  useEffect(() => { fetch('/api/analytics/recommendations').then(response => response.json()).then(setData).catch(() => setData({ recommendations: [] })); }, []);
  return <section className="card mb-5 border-emerald-800/30"><div className="flex items-center gap-2 mb-3"><Lightbulb size={17} className="text-emerald-300" /><div><p className="eyebrow text-emerald-300">Next best actions</p><h2 className="text-base font-semibold text-white mt-1">Gợi ý từ dữ liệu workspace</h2></div></div><div className="grid md:grid-cols-2 gap-3">{(data?.recommendations || []).map(item => <div className="soft-panel" key={item.title}><div className="flex items-start justify-between gap-2"><strong className="text-sm text-dark-100">{item.title}</strong><ArrowUpRight size={15} className="text-emerald-300" /></div><p className="text-xs text-dark-400 mt-2 leading-5">{item.detail}</p></div>)}</div></section>;
}
