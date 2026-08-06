'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, UserRound } from 'lucide-react';

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { fetch('/api/profile', { cache: 'no-store' }).then(response => response.json()).then(data => { if (data.profile) { setProfile(data.profile); setName(data.profile.display_name || ''); } }).catch(() => setMessage('Không thể tải hồ sơ.')); }, []);
  const save = async event => { event.preventDefault(); setSaving(true); setMessage(''); try { const response = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: name }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setProfile(data.profile); setMessage('Đã lưu hồ sơ.'); } catch (error) { setMessage(error.message || 'Không thể lưu hồ sơ.'); } finally { setSaving(false); } };
  return <div className="max-w-2xl animate-fadeIn"><p className="eyebrow">Tài khoản</p><h1 className="page-title mt-2">Hồ sơ cá nhân</h1><p className="page-subtitle mt-2">Quản lý thông tin hiển thị của tài khoản WangHie.</p><section className="card mt-6"><div className="flex items-center gap-3"><span className="account-avatar h-11 w-11 text-base">{(name || profile?.email || 'T').slice(0, 1).toUpperCase()}</span><div><h2 className="text-base font-semibold text-white">Thông tin cá nhân</h2><p className="text-xs text-dark-500">{profile?.email || 'Đang tải…'}</p></div></div><form className="mt-6 space-y-4" onSubmit={save}><label className="field-label" htmlFor="profile-name">Tên hiển thị</label><input id="profile-name" className="input-field" autoComplete="name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={80} required /><p className="text-xs text-dark-500">Vai trò: {profile?.role === 'admin' ? 'Admin' : 'User'}</p>{message && <p className="text-sm text-primary-300" role="status">{message}</p>}<button className="btn-primary" disabled={saving}>{saving ? <Loader2 size={16} className="animate-spin" /> : <UserRound size={16} />} Lưu hồ sơ</button></form></section><section className="card mt-5"><div className="flex items-center gap-3"><KeyRound size={18} className="text-primary-300" /><div><h2 className="text-base font-semibold text-white">Mật khẩu</h2><p className="text-xs text-dark-500 mt-1">Đổi mật khẩu trong Cài đặt tài khoản.</p></div></div></section></div>;
}
