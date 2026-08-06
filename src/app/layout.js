import './globals.css';
import { Inter, Be_Vietnam_Pro, JetBrains_Mono } from 'next/font/google';
import AppShell from '@/components/AppShell';
import { ToastProvider } from '@/components/ToastProvider';
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration';

const sans = Inter({ subsets: ['latin', 'vietnamese'], variable: '--font-sans', display: 'swap' });
const display = Be_Vietnam_Pro({ subsets: ['latin', 'vietnamese'], weight: ['500', '700', '800'], variable: '--font-display', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-mono', display: 'swap' });

export const metadata = {
  title: 'WangHie - Facebook Content Studio',
  description: 'WangHie giúp bạn tạo, duyệt, lên lịch và phân tích nội dung Facebook.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'),
  openGraph: {
    title: 'WangHie - Facebook Content Studio',
    description: 'Tạo, duyệt, lên lịch và phân tích nội dung Facebook trong một workspace.',
    siteName: 'WangHie',
    type: 'website',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0C0B09',
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className={`${sans.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="flex min-h-screen font-sans" suppressHydrationWarning>
        <ServiceWorkerRegistration />
        <ToastProvider>
          <AppShell>{children}</AppShell>
        </ToastProvider>
      </body>
    </html>
  );
}
