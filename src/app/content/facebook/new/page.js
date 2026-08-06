'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export default function NewFacebookPipelinePage() {
  const router = useRouter();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch('/api/content-pipelines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Không thể tạo pipeline.'); return data; })
      .then(data => router.replace(`/content/facebook/${data.pipeline.id}`))
      .catch(() => router.replace('/content/facebook'));
  }, [router]);
  return <main className="max-w-3xl"><div className="card"><div className="empty-state"><div className="w-7 h-7 rounded-full border-2 border-primary-400 border-t-transparent animate-spin mb-3" /><p className="empty-state-title">Đang tạo Facebook Pipeline</p><p className="empty-state-desc">Chuẩn bị không gian làm việc an toàn cho bản nháp của bạn.</p></div></div></main>;
}
