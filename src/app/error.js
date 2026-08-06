'use client';

import { useEffect } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

export default function ErrorPage({ reset }) {
  useEffect(() => { console.error('WangHie route error'); }, []);
  return <main className="min-h-screen flex items-center justify-center bg-dark-950 px-6"><div className="card max-w-md text-center"><TriangleAlert className="mx-auto text-amber-300" size={30} /><h1 className="text-xl font-semibold text-white mt-4">Không thể tải màn hình này</h1><p className="text-sm text-dark-400 mt-2">Dữ liệu chưa bị mất. Hãy thử tải lại hoặc quay về workspace.</p><div className="flex justify-center gap-2 mt-5"><button className="btn-primary" onClick={() => reset()}><RefreshCw size={15} /> Tải lại</button><a className="btn-secondary" href="/app">Về workspace</a></div></div></main>;
}
