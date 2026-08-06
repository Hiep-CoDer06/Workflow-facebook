'use client';

import { useEffect, useState } from 'react';
import { Clock3, Sparkles } from 'lucide-react';

export default function SmartCalendarPanel({ onSelect }) {
  const [data, setData] = useState(null);
  useEffect(() => { fetch('/api/calendar/suggestions').then(response => response.json()).then(setData).catch(() => setData({ slots: [] })); }, []);
  return <section className="card mb-5 border-primary-800/30"><div className="flex items-center justify-between gap-3 mb-3"><div><p className="eyebrow text-primary-300">Smart timing</p><h2 className="text-base font-semibold text-white mt-1">Khung giờ nên thử</h2></div><Sparkles size={18} className="text-primary-300" /></div><div className="grid md:grid-cols-3 gap-3">{(data?.slots || []).map(slot => <button className="soft-panel text-left hover:border-primary-700 transition-colors" key={slot.time} onClick={() => onSelect?.(slot.time)}><div className="flex items-center gap-2 text-primary-300"><Clock3 size={15} /><strong>{slot.time}</strong></div><p className="text-[11px] text-dark-500 mt-2">{slot.reason}</p></button>)}</div><p className="text-[11px] text-dark-500 mt-3">{data?.source === 'workspace' ? `Đề xuất dựa trên ${data.sampleSize} bài trong workspace.` : 'Đề xuất khởi đầu; hãy điều chỉnh theo dữ liệu Page thực tế.'}</p></section>;
}
