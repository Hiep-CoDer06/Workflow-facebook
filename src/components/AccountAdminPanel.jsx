'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, LockKeyhole, RefreshCw, ShieldCheck, Unlock, UsersRound } from 'lucide-react';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default function AccountAdminPanel() {
  const [accounts, setAccounts] = useState(undefined);
  const [currentEmail, setCurrentEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/accounts', { cache: 'no-store' });
      const result = await response.json();
      // A 403 is intentional for workspace owners who are not the platform admin.
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) setAccounts(null);
        else { setAccounts([]); setMessage(result.error || 'Không thể tải tài khoản.'); }
        return;
      }
      setAccounts(Array.isArray(result.accounts) ? result.accounts : []);
      setCurrentEmail(result.currentEmail || '');
    } catch {
      setAccounts([]);
      setMessage('Không thể kết nối tới máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const perform = async (payload, successMessage) => {
    setBusyId(payload.id);
    setMessage('');
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể cập nhật tài khoản.');
      setMessage(successMessage);
      setResetTarget(null);
      setNewPassword('');
      await load();
    } catch (error) {
      setMessage(error.message || 'Không thể cập nhật tài khoản.');
    } finally {
      setBusyId(null);
    }
  };

  const changeStatus = account => {
    const nextStatus = account.status === 'active' ? 'disabled' : 'active';
    const label = nextStatus === 'disabled' ? 'khóa' : 'mở khóa';
    if (!window.confirm(`Bạn có chắc muốn ${label} tài khoản ${account.email}?`)) return;
    perform({ action: 'status', id: account.id, status: nextStatus }, `Đã ${label} tài khoản ${account.email}.`);
  };

  const submitReset = event => {
    event.preventDefault();
    if (!resetTarget) return;
    perform({ action: 'reset_password', id: resetTarget.id, password: newPassword }, `Đã đặt lại mật khẩu cho ${resetTarget.email}.`);
  };

  const changeRole = account => {
    const nextRole = account.role === 'admin' ? 'user' : 'admin';
    const label = nextRole === 'admin' ? 'cấp quyền Admin cho' : 'hạ quyền thành User của';
    if (!window.confirm(`Bạn có chắc muốn ${label} ${account.email}?`)) return;
    perform({ action: 'role', id: account.id, role: nextRole }, `Đã cập nhật vai trò của ${account.email}.`);
  };

  if (accounts === undefined) return null;
  if (accounts === null) return null;

  return (
    <section className="card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-primary-300"><ShieldCheck size={17} /><h2 className="text-base font-semibold text-white">Tài khoản nền tảng</h2></div>
          <p className="mt-2 text-xs text-dark-400">Chỉ Platform Admin được xem danh sách, khóa/mở khóa và đặt lại mật khẩu. Mật khẩu gốc không được lưu hoặc hiển thị.</p>
        </div>
        <button type="button" className="btn-secondary text-xs" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {message && <div className="notice mt-4" role="status">{message}</div>}

      {resetTarget && (
        <form className="soft-panel mt-4" onSubmit={submitReset}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="field flex-1">
              <span>Mật khẩu mới cho {resetTarget.email}</span>
              <input className="input mt-2" type="password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={8} maxLength={128} autoComplete="new-password" placeholder="Ít nhất 8 ký tự, gồm chữ và số" required />
            </label>
            <div className="flex gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => { setResetTarget(null); setNewPassword(''); }}>Hủy</button>
              <button type="submit" className="btn-primary text-xs" disabled={busyId === resetTarget.id}>{busyId === resetTarget.id ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Đặt lại</button>
            </div>
          </div>
        </form>
      )}

      <div className="mt-4 overflow-x-auto rounded-xl border border-white/8">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-white/[0.03] text-xs text-dark-400"><tr><th className="px-4 py-3 font-medium">Tài khoản</th><th className="px-4 py-3 font-medium">Vai trò</th><th className="px-4 py-3 font-medium">Trạng thái</th><th className="px-4 py-3 font-medium">Tạo lúc</th><th className="px-4 py-3 font-medium text-right">Thao tác</th></tr></thead>
          <tbody className="divide-y divide-white/8">
            {accounts.map(account => {
              const isCurrent = account.email === currentEmail;
              const disabled = busyId === account.id;
              return <tr key={account.id} className="text-dark-200">
                <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="brand-mark w-8 h-8 shrink-0">{account.email.slice(0, 1).toUpperCase()}</span><div><p className="font-medium text-white">{account.display_name || account.email}</p><p className="text-xs text-dark-500">{account.email}{isCurrent ? ' · Bạn' : ''}</p></div></div></td>
                <td className="px-4 py-3"><span className="badge">{account.role === 'admin' ? 'admin' : 'user'}</span></td>
                <td className="px-4 py-3"><span className={account.status === 'active' ? 'badge text-emerald-300' : 'badge text-amber-200'}>{account.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}</span></td>
                <td className="px-4 py-3 text-xs text-dark-400">{formatDate(account.created_at)}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-2"><button type="button" className="btn-secondary text-xs" onClick={() => { setResetTarget(account); setNewPassword(''); }} disabled={disabled}>{disabled ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Đặt lại</button><button type="button" className="btn-secondary text-xs" onClick={() => changeRole(account)} disabled={disabled || (isCurrent && account.role === 'admin')}>{account.role === 'admin' ? 'Hạ quyền' : 'Cấp Admin'}</button><button type="button" className={account.status === 'active' ? 'btn-secondary text-xs text-amber-200' : 'btn-secondary text-xs text-emerald-200'} onClick={() => changeStatus(account)} disabled={disabled || isCurrent}>{account.status === 'active' ? <LockKeyhole size={14} /> : <Unlock size={14} />}{account.status === 'active' ? 'Khóa' : 'Mở khóa'}</button></div></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {!accounts.length && <div className="empty-state mt-4"><UsersRound size={18} /> Chưa có tài khoản đăng ký.</div>}
    </section>
  );
}
