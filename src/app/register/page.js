'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail, UserRound } from 'lucide-react';

function passwordHint(password) {
  if (!password) return { label: 'Tối thiểu 8 ký tự, gồm chữ và số.', tone: 'text-dark-500' };
  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) return { label: 'Mật khẩu cần 8 ký tự, gồm chữ và số.', tone: 'text-amber-300' };
  if (password.length < 12) return { label: 'Ổn. Dùng passphrase dài hơn để bảo mật hơn.', tone: 'text-primary-300' };
  return { label: 'Mật khẩu mạnh.', tone: 'text-emerald-300' };
}

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirmPassword: '', acceptTerms: false });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const hint = useMemo(() => passwordHint(form.password), [form.password]);
  const passwordsMatch = !form.confirmPassword || form.password === form.confirmPassword;
  const valid = form.displayName.trim().length >= 2 && /^\S+@\S+\.\S+$/.test(form.email) && hint.tone !== 'text-amber-300' && form.password.length >= 8 && passwordsMatch && form.acceptTerms;
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    if (!valid || loading) return;
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.');
      router.replace('/onboarding');
    } catch (submitError) { setError(submitError.message); } finally { setLoading(false); }
  }

  return <main className="auth-shell"><section className="auth-card" aria-labelledby="register-title">
    <Link href="/" className="auth-brand"><span className="brand-mark">W</span><span>WangHie</span></Link>
    <p className="eyebrow mt-8">Tạo workspace riêng</p><h1 id="register-title">Tạo tài khoản</h1><p>Quản lý dự án video, nội dung và kết nối của riêng bạn.</p>
    <form onSubmit={submit} className="auth-form">
      <label htmlFor="register-name">Họ và tên<div className="auth-input"><UserRound size={16} /><input id="register-name" autoComplete="name" value={form.displayName} onChange={event => update('displayName', event.target.value)} minLength={2} maxLength={80} required /></div></label>
      <label htmlFor="register-email">Email<div className="auth-input"><Mail size={16} /><input id="register-email" type="email" autoComplete="email" value={form.email} onChange={event => update('email', event.target.value)} required /></div></label>
      <label htmlFor="register-password">Mật khẩu<div className="auth-input"><LockKeyhole size={16} /><input id="register-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={event => update('password', event.target.value)} minLength={8} maxLength={128} required /><button type="button" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div><small className={hint.tone}>{hint.label}</small></label>
      <label htmlFor="register-confirm-password">Xác nhận mật khẩu<div className="auth-input"><LockKeyhole size={16} /><input id="register-confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.confirmPassword} onChange={event => update('confirmPassword', event.target.value)} minLength={8} maxLength={128} aria-invalid={!passwordsMatch} required /></div>{!passwordsMatch && <small className="text-red-300">Xác nhận mật khẩu chưa khớp.</small>}</label>
      <label className="flex items-start gap-2 text-xs text-dark-400"><input type="checkbox" className="mt-0.5" checked={form.acceptTerms} onChange={event => update('acceptTerms', event.target.checked)} /> <span>Tôi đồng ý với <Link href="/legal/terms" className="text-primary-300">Điều khoản sử dụng</Link> và <Link href="/legal/privacy" className="text-primary-300">Chính sách bảo mật</Link>.</span></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="btn-primary w-full" type="submit" disabled={loading || !valid}>{loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}{loading ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}</button>
    </form>
    <p className="auth-footer">Đã có tài khoản? <Link href="/login">Đăng nhập</Link></p>
  </section></main>;
}
