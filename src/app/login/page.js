'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Loader2, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessKey, setAccessKey] = useState('');
  const [mode, setMode] = useState('password');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'password' ? { email, password } : { email, accessKey }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Không thể đăng nhập.');
      const nextPath = new URLSearchParams(window.location.search).get('next');
      router.replace(nextPath?.startsWith('/') ? nextPath : '/app');
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  }

  return <main className="auth-shell"><section className="auth-card" aria-labelledby="login-title">
    <Link href="/" className="auth-brand"><span className="brand-mark">W</span><span>WangHie</span></Link>
    <p className="eyebrow mt-8">Workspace an toàn</p>
    <h1 id="login-title">Đăng nhập</h1>
    <p>Truy cập các dự án video, kết nối và nội dung trong workspace của bạn.</p>

    <div className="auth-mode-switch" aria-label="Phương thức đăng nhập"><button type="button" className={mode === 'password' ? 'is-active' : ''} onClick={() => { setMode('password'); setError(''); }} aria-pressed={mode === 'password'}>Tài khoản</button><button type="button" className={mode === 'beta' ? 'is-active' : ''} onClick={() => { setMode('beta'); setError(''); }} aria-pressed={mode === 'beta'}>Mã Beta</button></div>

    <form onSubmit={submit} className="auth-form">
      <label htmlFor="login-email">Email<div className="auth-input"><Mail size={16} /><input id="login-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></div></label>
      {mode === 'password' ? <label htmlFor="login-password">Mật khẩu<div className="auth-input"><LockKeyhole size={16} /><input id="login-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} minLength={8} required /></div></label> : <label htmlFor="login-access-key">Mã truy cập Beta<div className="auth-input"><KeyRound size={16} /><input id="login-access-key" type="password" autoComplete="current-password" value={accessKey} onChange={event => setAccessKey(event.target.value)} required /></div></label>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="btn-primary w-full" type="submit" disabled={loading}>{loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}{loading ? 'Đang xác thực…' : 'Đăng nhập'}</button>
    </form>
    <p className="auth-footer">Chưa có tài khoản? <Link href="/register">Đăng ký miễn phí</Link></p>
    <p className="auth-security"><ShieldCheck size={14} /> Phiên đăng nhập được bảo vệ bằng cookie HTTP-only.</p>
  </section></main>;
}
