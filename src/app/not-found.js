import Link from 'next/link';

export default function NotFound() {
  return <main className="min-h-screen flex items-center justify-center bg-dark-950 px-6"><div className="card max-w-md text-center"><p className="eyebrow">404</p><h1 className="text-2xl font-semibold text-white mt-2">Không tìm thấy trang</h1><p className="text-sm text-dark-400 mt-2">Đường dẫn này không tồn tại hoặc đã được thay đổi.</p><Link href="/app" className="btn-primary inline-flex mt-5">Về workspace</Link></div></main>;
}
