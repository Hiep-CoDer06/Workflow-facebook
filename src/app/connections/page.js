'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CircleAlert, ExternalLink, FileSpreadsheet, FolderOpen, KeyRound, Link2, Loader2, RefreshCw, ShieldCheck, Unplug, Video } from 'lucide-react';

const providerMeta = {
  facebook: { name: 'Facebook', eyebrow: 'Publishing', description: 'Chọn Page riêng để WangHie đăng bài và chạy lịch bằng token của bạn.', icon: Link2, accent: 'border-blue-500/40 bg-blue-500/[0.06]' },
  google: { name: 'Google Workspace', eyebrow: 'Sheets + Drive', description: 'Kết nối Google account rồi chọn Sheet và thư mục Drive cho workspace của bạn.', icon: FileSpreadsheet, accent: 'border-emerald-500/40 bg-emerald-500/[0.06]' },
  openai: { name: 'OpenAI', eyebrow: 'Content intelligence', description: 'Dùng API key riêng của bạn cho AI content, Autopilot và biến thể bài viết.', icon: KeyRound, accent: 'border-violet-500/40 bg-violet-500/[0.06]' },
  gemini: { name: 'Gemini / Veo', eyebrow: 'Video generation', description: 'Dùng Veo để tự tạo video từ nội dung trong Google Sheet.', icon: Video, accent: 'border-amber-500/40 bg-amber-500/[0.06]' },
};

export default function ConnectionsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [message, setMessage] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [googleConfig, setGoogleConfig] = useState({ sheetId: '', sheetName: 'Sheet1', folderId: '' });

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/connections', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể tải trạng thái kết nối.');
      setData(result);
      const google = result.connections?.find(item => item.provider === 'google');
      if (google?.metadata) setGoogleConfig(current => ({ ...current, ...google.metadata }));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const connections = useMemo(() => Object.fromEntries((data?.connections || []).map(item => [item.provider, item])), [data]);

  const disconnect = async provider => {
    if (!window.confirm(`Ngắt kết nối ${providerMeta[provider].name}?`)) return;
    setSaving(provider);
    try {
      const response = await fetch(`/api/connections?provider=${provider}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể ngắt kết nối.');
      setMessage(`${providerMeta[provider].name} đã được ngắt kết nối.`);
      await load();
    } catch (error) { setMessage(error.message); } finally { setSaving(''); }
  };

  const saveOpenAI = async event => {
    event.preventDefault();
    setSaving('openai');
    try {
      const response = await fetch('/api/connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'openai', apiKey: openaiKey }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể lưu OpenAI key.');
      setOpenaiKey(''); setMessage('OpenAI đã kết nối an toàn.'); await load();
    } catch (error) { setMessage(error.message); } finally { setSaving(''); }
  };

  const saveGoogle = async event => {
    event.preventDefault();
    setSaving('google');
    try {
      const response = await fetch('/api/connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'google', ...googleConfig }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể lưu Google config.');
      setMessage('Google Sheets và Drive đã được lưu cho tài khoản này.'); await load();
    } catch (error) { setMessage(error.message); } finally { setSaving(''); }
  };

  const facebook = connections.facebook;
  const google = connections.google;
  const openai = connections.openai;
  const gemini = connections.gemini;

  return (
    <div className="max-w-6xl animate-fadeIn">
      <div className="relative overflow-hidden rounded-2xl border border-dark-700 bg-dark-900/80 p-6 md:p-8 mb-6">
        <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-primary-500/10 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div>
            <p className="eyebrow">Connection Center / private workspace</p>
            <h1 className="page-title mt-2">Kết nối tài khoản của bạn</h1>
            <p className="page-subtitle max-w-2xl">Mỗi user có bộ Facebook, Google và OpenAI riêng. WangHie chỉ dùng connection của người đang đăng nhập, không dùng chung token giữa các tài khoản.</p>
          </div>
          <button className="btn-secondary shrink-0" onClick={load} disabled={loading}>{loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Kiểm tra lại</button>
        </div>
      </div>

      {message && <div className="notice mb-5 flex items-start gap-2"><CircleAlert size={16} className="mt-0.5 shrink-0" /> <span>{message}</span></div>}
      {data && !data.encryptionConfigured && <div className="notice mb-5 flex items-start gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0" /><span>Local mode đang dùng khóa mã hóa fallback. Trước khi deploy production, hãy cấu hình <code>CONNECTION_ENCRYPTION_KEY</code>.</span></div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className={`card border ${providerMeta.facebook.accent}`}>
          <ProviderHeader provider="facebook" connected={facebook?.connected} />
          <p className="text-sm text-dark-300 leading-6 mt-4">{providerMeta.facebook.description}</p>
          <div className="soft-panel mt-5"><p className="text-xs text-dark-500">Trạng thái</p><p className="text-sm text-dark-100 mt-1">{facebook?.detail || 'Đang kiểm tra...'}</p></div>
          {facebook?.metadata?.accounts?.length > 0 && <div className="mt-4"><label className="field-label">Facebook Page</label><select className="select-field mt-2 w-full" value={facebook.metadata.selectedPageId || ''} onChange={async event => { setSaving('facebook'); try { const response = await fetch('/api/facebook/pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pageId: event.target.value }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setMessage(`Đã chọn ${result.page?.name || 'Facebook Page'}.`); await load(); } catch (error) { setMessage(error.message); } finally { setSaving(''); } }}><option value="">Chọn Page...</option>{facebook.metadata.accounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>}
          <div className="flex flex-wrap gap-2 mt-5"><a href="/api/facebook/oauth/start" className="btn-primary"><Link2 size={15} /> {facebook?.metadata?.accounts?.length ? 'Kết nối lại' : 'Kết nối Facebook'}</a>{facebook?.connected && <button className="btn-secondary" onClick={() => disconnect('facebook')} disabled={saving === 'facebook'}><Unplug size={15} /> Ngắt</button>}</div>
        </section>

        <section className={`card border ${providerMeta.google.accent}`}>
          <ProviderHeader provider="google" connected={google?.connected} />
          <p className="text-sm text-dark-300 leading-6 mt-4">{providerMeta.google.description}</p>
          <div className="grid gap-3 mt-5"><div><label className="field-label">Google Sheet ID</label><input className="input-field mt-2 w-full" value={googleConfig.sheetId} onChange={event => setGoogleConfig({ ...googleConfig, sheetId: event.target.value })} placeholder="1AbC..." /></div><div><label className="field-label">Tên tab</label><input className="input-field mt-2 w-full" value={googleConfig.sheetName} onChange={event => setGoogleConfig({ ...googleConfig, sheetName: event.target.value })} /></div><div><label className="field-label flex items-center gap-1"><FolderOpen size={13} /> Drive folder ID</label><input className="input-field mt-2 w-full" value={googleConfig.folderId} onChange={event => setGoogleConfig({ ...googleConfig, folderId: event.target.value })} placeholder="Folder ID" /></div></div>
          <div className="flex flex-wrap gap-2 mt-5"><a href="/api/google/oauth/start" className="btn-primary"><ExternalLink size={15} /> {google?.connected ? 'Kết nối lại Google' : 'Kết nối Google'}</a>{google?.connected && <><button className="btn-secondary" onClick={saveGoogle} disabled={saving === 'google'}>{saving === 'google' ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />} Lưu cấu hình</button><button className="btn-secondary" onClick={() => disconnect('google')} disabled={saving === 'google'}><Unplug size={15} /> Ngắt</button></>}</div>
        </section>

        <section className={`card border ${providerMeta.openai.accent}`}>
          <ProviderHeader provider="openai" connected={openai?.connected} />
          <p className="text-sm text-dark-300 leading-6 mt-4">{providerMeta.openai.description}</p>
          <div className="soft-panel mt-5"><p className="text-xs text-dark-500">Trạng thái</p><p className="text-sm text-dark-100 mt-1">{openai?.detail || 'Đang kiểm tra...'}</p></div>
          <form onSubmit={saveOpenAI} className="mt-5"><label className="field-label">OpenAI API key</label><input className="input-field mt-2 w-full" type="password" value={openaiKey} onChange={event => setOpenaiKey(event.target.value)} placeholder={openai?.connected ? 'Nhập key mới để thay thế' : 'sk-...'} autoComplete="off" /><p className="text-xs text-dark-500 mt-2">Key chỉ gửi tới server qua HTTPS và được mã hóa trước khi lưu.</p><div className="flex flex-wrap gap-2 mt-4"><button className="btn-primary" type="submit" disabled={saving === 'openai' || !openaiKey.trim()}>{saving === 'openai' ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} {openai?.connected ? 'Đổi API key' : 'Kết nối OpenAI'}</button>{openai?.connected && <button type="button" className="btn-secondary" onClick={() => disconnect('openai')} disabled={saving === 'openai'}><Unplug size={15} /> Ngắt</button>}</div></form>
        </section>

        <section className={`card border ${providerMeta.gemini.accent}`}>
          <ProviderHeader provider="gemini" connected={gemini?.connected} />
          <p className="text-sm text-dark-300 leading-6 mt-4">{providerMeta.gemini.description}</p>
          <div className="soft-panel mt-5"><p className="text-xs text-dark-500">Trạng thái</p><p className="text-sm text-dark-100 mt-1">{gemini?.detail || 'Đang kiểm tra...'}</p></div>
          <form onSubmit={async event => { event.preventDefault(); setSaving('gemini'); try { const response = await fetch('/api/connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'gemini', apiKey: geminiKey }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setGeminiKey(''); setMessage('Gemini / Veo đã kết nối an toàn.'); await load(); } catch (error) { setMessage(error.message); } finally { setSaving(''); } }} className="mt-5"><label className="field-label">Gemini API key</label><input className="input-field mt-2 w-full" type="password" value={geminiKey} onChange={event => setGeminiKey(event.target.value)} placeholder={gemini?.connected ? 'Nhập key mới để thay thế' : 'AIza...'} autoComplete="off" /><p className="text-xs text-dark-500 mt-2">Cần key có quyền gọi model Veo.</p><div className="flex flex-wrap gap-2 mt-4"><button className="btn-primary" type="submit" disabled={saving === 'gemini' || !geminiKey.trim()}>{saving === 'gemini' ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} {gemini?.connected ? 'Đổi API key' : 'Kết nối Veo'}</button>{gemini?.connected && <button type="button" className="btn-secondary" onClick={() => disconnect('gemini')} disabled={saving === 'gemini'}><Unplug size={15} /> Ngắt</button>}</div></form>
        </section>
      </div>

      <div className="card mt-6"><div className="flex items-start gap-3"><ShieldCheck className="text-emerald-300 shrink-0" size={20} /><div><p className="text-sm font-semibold text-white">Nguyên tắc dữ liệu</p><p className="text-sm text-dark-400 mt-1 leading-6">Access token và API key không bao giờ được trả về frontend. Khi ngắt kết nối, credential của đúng user/provider sẽ bị xóa; các connection khác không bị ảnh hưởng.</p></div></div></div>
    </div>
  );
}

function ProviderHeader({ provider, connected }) {
  const meta = providerMeta[provider];
  const Icon = meta.icon;
  return <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-xl bg-dark-950/70 border border-dark-600 flex items-center justify-center"><Icon size={20} className="text-primary-300" /></div><div><p className="eyebrow">{meta.eyebrow}</p><h2 className="text-base font-semibold text-white mt-1">{meta.name}</h2></div></div>{connected ? <CheckCircle2 className="text-emerald-300" size={20} /> : <CircleAlert className="text-amber-300" size={20} />}</div>;
}
