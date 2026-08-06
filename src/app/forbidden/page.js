import Link from 'next/link';

export default function ForbiddenPage() {
  return <main className="auth-shell"><section className="auth-card text-center" aria-labelledby="forbidden-title"><span className="auth-brand mx-auto"><span className="brand-mark">W</span><span>WangHie</span></span><p className="eyebrow mt-8">403 / Access denied</p><h1 id="forbidden-title">Bạn không có quyền truy cập khu vực này</h1><p>Hãy quay lại workspace của bạn hoặc đăng nhập bằng tài khoản có quyền phù hợp.</p><Link href="/app" className="btn-primary mt-6">Về Dashboard</Link></section></main>;
}
