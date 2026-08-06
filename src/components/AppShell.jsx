'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';

const PUBLIC_ROUTES = new Set(['/', '/login', '/register', '/forbidden', '/status', '/feedback', '/pricing', '/legal/privacy', '/legal/terms']);

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_ROUTES.has(pathname);
  const [authChecked, setAuthChecked] = useState(isPublic);

  useEffect(() => {
    if (isPublic) { setAuthChecked(true); return undefined; }
    let active = true;
    setAuthChecked(false);
    fetch('/api/auth/session', { cache: 'no-store' })
      .then(response => {
        if (!response.ok) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        else if (active) setAuthChecked(true);
      })
      .catch(() => router.replace(`/login?next=${encodeURIComponent(pathname)}`));
    return () => { active = false; };
  }, [isPublic, pathname, router]);

  return (
    <>
      <a href="#main-content" className="skip-to-content">Chuyển đến nội dung chính</a>
      {!isPublic && <Sidebar />}
      <main
        id="main-content"
        className={isPublic ? 'min-h-screen w-full flex-1' : 'flex-1 lg:ml-[var(--sidebar-width)] p-4 pt-16 lg:p-8 lg:pt-8 overflow-y-auto min-h-screen'}
      >
        {authChecked ? children : <div className="min-h-[40vh] flex items-center justify-center text-sm text-dark-500" role="status" aria-live="polite">Đang kiểm tra workspace...</div>}
      </main>
    </>
  );
}
