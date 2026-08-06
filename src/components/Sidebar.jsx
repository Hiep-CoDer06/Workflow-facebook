'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BarChart3, BookOpen, Brain, CalendarDays, ChevronDown, ChevronRight, Clapperboard, FileText, FolderCog, Home, Images, LayoutTemplate, LogOut, Menu, PanelLeftClose, PanelLeftOpen, PanelsTopLeft, Plus, ShieldCheck, Sparkles, UserRound, Video } from 'lucide-react';

const GROUPS = [
  { id: 'content', label: 'Nội dung', icon: FileText, children: [{ label: 'Bài đăng', href: '/posts', icon: FileText }, { label: 'Facebook Pipeline', href: '/content/facebook', icon: PanelsTopLeft }, { label: 'Lịch đăng', href: '/calendar', icon: CalendarDays }, { label: 'Autopilot', href: '/autopilot', icon: Sparkles }, { label: 'Auto Campaign', href: '/automation', icon: Sparkles }] },
  { id: 'video', label: 'Video', icon: Clapperboard, children: [{ label: 'Video Studio', href: '/video-studio', icon: Video }, { label: 'Video Templates', href: '/video-templates', icon: LayoutTemplate }, { label: 'Thư viện Media', href: '/media', icon: Images }, { label: 'Content → Video', href: '/video-workflows', icon: Clapperboard }, { label: 'Export & Publish', href: '/video-publish', icon: Video }] },
  { id: 'tools', label: 'Khám phá', icon: BookOpen, children: [{ label: 'Analytics', href: '/analytics', icon: BarChart3 }, { label: 'Content Intelligence', href: '/intelligence', icon: Brain }, { label: 'Inbox', href: '/inbox', icon: FileText }, { label: 'Templates nội dung', href: '/templates', icon: LayoutTemplate }, { label: 'Kết nối', href: '/connections', icon: FolderCog }, { label: 'Safety Center', href: '/safety', icon: ShieldCheck }, { label: 'Import / Export', href: '/data', icon: FolderCog }, { label: 'Billing & usage', href: '/billing', icon: BarChart3 }] },
];

const ADMIN_GROUP = { id: 'admin', label: 'Quản trị', icon: ShieldCheck, children: [{ label: 'Tổng quan quản trị', href: '/admin', icon: ShieldCheck }, { label: 'Team workspace', href: '/team', icon: UserRound }, { label: 'Nhật ký hoạt động', href: '/audit', icon: FileText }] };

function routeMatches(pathname, href) { return pathname === href || pathname.startsWith(`${href}/`); }
function groupForPath(pathname, groups) { return groups.find(group => group.children.some(item => routeMatches(pathname, item.href)))?.id || null; }

function SidebarItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon;
  const active = routeMatches(usePathname(), item.href);
  return <Link href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined} aria-current={active ? 'page' : undefined} className={`sidebar-item ${active ? 'is-active' : ''} ${collapsed ? 'is-collapsed-item' : ''}`}><Icon size={18} strokeWidth={1.9} /><span>{item.label}</span></Link>;
}

function SidebarGroup({ group, open, collapsed, onToggle, onNavigate }) {
  const pathname = usePathname();
  const Icon = group.icon;
  const active = group.children.some(item => routeMatches(pathname, item.href));
  const panelId = `sidebar-group-${group.id}`;
  return <div className={`sidebar-group ${open ? 'is-open' : ''} ${active ? 'has-active-child' : ''}`}>
    <button type="button" className={`sidebar-group-trigger ${collapsed ? 'is-collapsed-item' : ''}`} onClick={onToggle} aria-expanded={open} aria-controls={panelId} title={collapsed ? group.label : undefined}><Icon size={19} strokeWidth={1.9} /><span>{group.label}</span>{collapsed ? null : open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
    {open && <div id={panelId} className={collapsed ? 'sidebar-flyout' : 'sidebar-submenu'}>{group.children.map(item => <SidebarItem key={item.href} item={item} collapsed={false} onNavigate={onNavigate} />)}</div>}
  </div>;
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const sidebarRef = useRef(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [openGroup, setOpenGroup] = useState(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [identity, setIdentity] = useState({ email: '', accountRole: 'user', isAdmin: false });
  const groups = identity.isAdmin ? [...GROUPS, ADMIN_GROUP] : GROUPS;
  const currentGroup = groupForPath(pathname, groups);

  useEffect(() => {
    const saved = window.localStorage.getItem('wanghie-sidebar-collapsed') === 'true';
    setCollapsed(saved);
  }, []);
  useEffect(() => { document.documentElement.style.setProperty('--sidebar-width', collapsed ? '72px' : '256px'); window.localStorage.setItem('wanghie-sidebar-collapsed', String(collapsed)); }, [collapsed]);
  useEffect(() => { if (currentGroup) setOpenGroup(currentGroup); }, [currentGroup]);
  useEffect(() => { fetch('/api/workspace/me', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).then(data => { if (data) setIdentity({ email: data.email || '', accountRole: data.accountRole || 'user', isAdmin: Boolean(data.isAdmin) }); }).catch(() => {}); }, []);
  useEffect(() => {
    const close = event => { if (sidebarRef.current && !sidebarRef.current.contains(event.target)) { setAccountOpen(false); if (collapsed) setOpenGroup(currentGroup); } };
    const key = event => { if (event.key === 'Escape') { setMobileOpen(false); setAccountOpen(false); if (collapsed) setOpenGroup(null); } };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, [collapsed, currentGroup]);
  useEffect(() => { document.body.style.overflow = mobileOpen ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [mobileOpen]);

  const navigate = () => setMobileOpen(false);
  const toggleGroup = id => setOpenGroup(current => current === id ? null : id);
  const toggleCollapsed = () => { setCollapsed(value => !value); setOpenGroup(currentGroup); };
  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {}); router.replace('/login'); };
  const displayName = identity.email ? identity.email.split('@')[0] : 'Tài khoản';

  return <>
    <button className="mobile-menu-button" onClick={() => setMobileOpen(true)} aria-label="Mở menu"><Menu size={21} /></button>
    {mobileOpen && <button className="mobile-overlay" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" />}
    <aside ref={sidebarRef} className={`app-sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="Điều hướng chính">
      <div className="sidebar-brand"><Link href="/app" onClick={navigate} className="flex items-center gap-3"><span className="brand-mark">W</span><span className="sidebar-brand-copy"><strong>WangHie</strong><small>Video workspace</small></span></Link><button type="button" className="sidebar-collapse" onClick={toggleCollapsed} aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'} title={collapsed ? 'Mở rộng' : 'Thu gọn'}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button></div>
      <div className="sidebar-create"><Link href="/video-studio" className="btn-primary" onClick={navigate} title={collapsed ? 'Dự án video mới' : undefined}><Plus size={18} /><span>Dự án video mới</span></Link></div>
      <nav className="sidebar-navigation" aria-label="Các khu vực làm việc">
        <SidebarItem item={{ label: 'Dashboard', href: '/app', icon: Home }} collapsed={collapsed} onNavigate={navigate} />
        {groups.filter(group => group.id === 'content' || group.id === 'video').map(group => <SidebarGroup key={group.id} group={group} open={openGroup === group.id} collapsed={collapsed} onToggle={() => toggleGroup(group.id)} onNavigate={navigate} />)}
        <SidebarItem item={{ label: 'Brand Brain', href: '/brand', icon: Brain }} collapsed={collapsed} onNavigate={navigate} />
        {groups.filter(group => group.id !== 'content' && group.id !== 'video').map(group => <SidebarGroup key={group.id} group={group} open={openGroup === group.id} collapsed={collapsed} onToggle={() => toggleGroup(group.id)} onNavigate={navigate} />)}
      </nav>
      <div className="sidebar-account"><button type="button" className="account-trigger" onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" title={collapsed ? 'Tài khoản' : undefined}><span className="account-avatar">{displayName.slice(0, 1).toUpperCase()}</span><span className="account-copy"><strong>{displayName}</strong><small>{identity.accountRole === 'admin' ? 'Admin' : identity.email || 'Tài khoản'}</small></span><ChevronDown className="account-chevron" size={16} /></button>{accountOpen && <div className={`account-menu ${collapsed ? 'is-collapsed-menu' : ''}`} role="menu"><Link href="/profile" role="menuitem" onClick={() => { setAccountOpen(false); navigate(); }}><UserRound size={16} /> Hồ sơ cá nhân</Link><Link href="/settings" role="menuitem" onClick={() => { setAccountOpen(false); navigate(); }}><FolderCog size={16} /> Cài đặt</Link><div className="account-menu-divider" /><button type="button" role="menuitem" onClick={logout}><LogOut size={16} /> Đăng xuất</button></div>}</div>
    </aside>
  </>;
}
