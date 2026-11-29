import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu, X, Search, Bell, MessageSquare, ChevronDown, LogOut, User, Settings, Plus,
  PanelLeftClose, PanelLeftOpen, Sparkles, ShieldCheck, CheckCheck, Trash2, ExternalLink, AlertTriangle, Building2,
} from 'lucide-react';
import { DashboardBrand } from '../Brand';
import { Avatar, Badge, Button, IconButton } from '../ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { NAV_SECTIONS, ACCOUNT_NAV, ROLE_LABELS } from '../../lib/constants';
import { cn, timeAgo, statusTone } from '../../lib/utils';

function useClickOutside(onOutside) {
  const ref = useRef(null);
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onOutside]);
  return ref;
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { notifications, unread, unreadMessages, markAllRead, markRead, remove } = useNotifications();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const userMenuRef = useClickOutside(() => setUserMenu(false));
  const notifRef = useClickOutside(() => setNotifOpen(false));

  useEffect(() => {
    setMobileOpen(false);
    setUserMenu(false);
    setNotifOpen(false);
  }, [location.pathname, location.search]);

  const sections = NAV_SECTIONS[user?.role] || NAV_SECTIONS.customer;

  const isNavActive = (item) => {
    const [path, query] = item.to.split('?');
    const pathMatch = item.end
      ? location.pathname === path
      : location.pathname === path || location.pathname.startsWith(`${path}/`);
    if (!pathMatch || !query) return pathMatch;
    const params = new URLSearchParams(location.search);
    return query.split('&').every((part) => {
      const [key, value] = part.split('=');
      return params.get(key) === value;
    });
  };

  const submitSearch = (e) => {
    e.preventDefault();
    const query = String(new FormData(e.currentTarget).get('q') || '').trim();
    if (query) navigate(`/properties?q=${encodeURIComponent(query)}`);
  };

  const renderSearchForm = (className) => (
    <form onSubmit={submitSearch} className={cn('relative', className)}>
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
      <input
        name="q"
        placeholder="Search properties, customers, receipts…"
        className="h-10 w-full rounded-xl border border-navy-200 bg-navy-50/60 pl-9 pr-3 text-sm text-navy-800 placeholder:text-navy-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/10"
      />
    </form>
  );

  const renderSidebar = (compact) => (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center border-b border-white/10 px-4', compact ? 'justify-center' : 'justify-between')}>
        {compact ? <DashboardBrand className="scale-90" /> : <DashboardBrand />}
        <button type="button" onClick={() => setCollapsed((c) => !c)} className="hidden text-navy-400 hover:text-white lg:block" aria-label="Toggle sidebar">
          {compact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button type="button" onClick={() => setMobileOpen(false)} className="text-navy-400 hover:text-white lg:hidden" aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      {!compact && (
        <div className="border-b border-white/10 p-3">
          {renderSearchForm('lg:hidden')}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2.5 py-4">
        {sections.map((section) => (
          <div key={section.title} className="mb-5">
            {!compact && <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-500">{section.title}</p>}
            <nav className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={item.label}
                    className={cn(
                      'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
                      active ? 'bg-brand-600 text-white shadow-sm shadow-brand-900/30' : 'text-navy-300 hover:bg-white/[0.06] hover:text-white',
                      compact && 'justify-center px-0'
                    )}
                  >
                    <Icon className={cn('h-[17px] w-[17px] shrink-0', active ? 'text-white' : 'text-navy-400 group-hover:text-brand-300')} />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}

        {!compact && !sections.some((section) => section.items.some((item) => item.to === '/properties')) && (
          <div className="mb-4">
            <NavLink
              to="/properties"
              title="Marketplace"
              className={cn(
                'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
                location.pathname === '/properties' ? 'bg-white/10 text-white' : 'text-navy-300 hover:bg-white/[0.06] hover:text-white'
              )}
            >
              <Building2 className="h-[17px] w-[17px] shrink-0 text-navy-400 group-hover:text-brand-300" />
              <span className="truncate">Marketplace</span>
            </NavLink>
          </div>
        )}

        <div className="mb-4">
          {!compact && <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-500">Account</p>}
          <nav className="space-y-0.5">
            {ACCOUNT_NAV.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={cn(
                    'group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
                    active ? 'bg-white/10 text-white' : 'text-navy-300 hover:bg-white/[0.06] hover:text-white',
                    compact && 'justify-center px-0'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={cn('h-[17px] w-[17px] shrink-0', active ? 'text-brand-300' : 'text-navy-400 group-hover:text-brand-300')} />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </span>
                  {!compact && item.to === '/dashboard/messages' && unreadMessages > 0 && (
                    <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{unreadMessages}</span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

      {!compact && (
        <div className="border-t border-white/10 p-3">
          <div className="rounded-xl bg-gradient-to-br from-brand-600/20 to-brand-500/5 p-3 ring-1 ring-inset ring-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-brand-300"><Sparkles className="h-3.5 w-3.5" /> PropertyHub AI</div>
            <p className="mt-1 text-[11px] leading-snug text-navy-300">Describe your ideal home and let AI shortlist it for you.</p>
            <Link to="/dashboard/assistant" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-white hover:text-brand-200">
              Open assistant <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-white/[0.04] p-2">
            <Avatar user={user} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[10px] text-navy-400">{ROLE_LABELS[user?.role]}</p>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f9fd]">
      <aside className={cn('fixed inset-y-0 left-0 z-40 hidden bg-navy-950 transition-all duration-200 lg:block', collapsed ? 'w-[76px]' : 'w-[248px]')}>
        {renderSidebar(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[268px] bg-navy-950 shadow-lift animate-fade-in">
            {renderSidebar(false)}
          </aside>
        </div>
      )}

      <div className={cn('transition-all duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]')}>
        <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/90 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button type="button" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg text-navy-600 hover:bg-navy-50 lg:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>

            {renderSearchForm('hidden max-w-md flex-1 sm:block')}

            <div className="ml-auto flex items-center gap-1.5">
              <Button to="/properties" variant="ghost" size="sm" className="px-2 md:px-3">Browse</Button>
              <button
                type="button"
                onClick={() => navigate('/dashboard/messages')}
                className="relative grid h-9 w-9 place-items-center rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900"
                aria-label="Messages"
              >
                <MessageSquare className="h-4 w-4" />
                {unreadMessages > 0 && (
                  <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white">{unreadMessages > 9 ? '9+' : unreadMessages}</span>
                )}
              </button>

              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative grid h-9 w-9 place-items-center rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 && (
                    <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-lift animate-scale-in">
                    <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
                      <div>
                        <p className="text-sm font-bold text-navy-900">Notifications</p>
                        <p className="text-[11px] text-navy-500">{unread} unread</p>
                      </div>
                      <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700">
                        <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                      </button>
                    </div>
                    <div className="max-h-[380px] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-navy-400">You're all caught up.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div key={n._id} className={cn('group flex gap-3 border-b border-navy-50 px-4 py-3 hover:bg-navy-50/50', !n.read && 'bg-brand-50/40')}>
                            <span className={cn('mt-1 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-navy-200' : 'bg-brand-500')} />
                            <div className="min-w-0 flex-1">
                              <Link to={n.link || '/dashboard/notifications'} onClick={() => { markRead(n._id); setNotifOpen(false); }} className="block">
                                <p className="text-[13px] font-semibold text-navy-900">{n.title}</p>
                                <p className="mt-0.5 line-clamp-2 text-xs text-navy-500">{n.message}</p>
                                <p className="mt-1 text-[10px] text-navy-400">{timeAgo(n.createdAt)}</p>
                              </Link>
                            </div>
                            <button type="button" onClick={() => remove(n._id)} className="opacity-100 transition focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100" aria-label="Delete notification">
                              <Trash2 className="h-3.5 w-3.5 text-navy-400 hover:text-rose-500" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                    <Link to="/dashboard/notifications" onClick={() => setNotifOpen(false)} className="block border-t border-navy-100 px-4 py-2.5 text-center text-xs font-semibold text-brand-600 hover:bg-brand-50">
                      View all notifications
                    </Link>
                  </div>
                )}
              </div>

              <div className="relative" ref={userMenuRef}>
                <button type="button" onClick={() => setUserMenu((o) => !o)} className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-navy-50">
                  <Avatar user={user} size="sm" />
                  <span className="hidden text-left sm:block">
                    <span className="block max-w-[120px] truncate text-xs font-bold text-navy-900">{user?.name}</span>
                    <span className="block text-[10px] text-navy-500">{ROLE_LABELS[user?.role]}</span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-navy-400" />
                </button>
                {userMenu && (
                  <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-lift animate-scale-in">
                    <div className="border-b border-navy-100 px-4 py-3">
                      <p className="text-sm font-bold text-navy-900">{user?.name}</p>
                      <p className="truncate text-xs text-navy-500">{user?.email}</p>
                      <div className="mt-2 flex items-center gap-1.5">
                        <Badge status={user?.approvalStatus} size="sm">{user?.approvalStatus?.replace('_', ' ')}</Badge>
                        <Badge tone="slate" size="sm">{ROLE_LABELS[user?.role]}</Badge>
                      </div>
                    </div>
                    <div className="p-1.5">
                      <Link to="/dashboard/profile" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-navy-700 hover:bg-navy-50"><User className="h-4 w-4 text-navy-400" /> Profile & documents</Link>
                      <Link to="/dashboard/notifications" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-navy-700 hover:bg-navy-50"><Bell className="h-4 w-4 text-navy-400" /> Notifications</Link>
                      {['owner', 'agent'].includes(user?.role) && (
                        <Link to="/dashboard/properties/new" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-navy-700 hover:bg-navy-50"><Plus className="h-4 w-4 text-navy-400" /> Add listing</Link>
                      )}
                      {user?.role === 'superadmin' && (
                        <Link to="/dashboard/settings" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-navy-700 hover:bg-navy-50"><Settings className="h-4 w-4 text-navy-400" /> Platform settings</Link>
                      )}
                      <button type="button" onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"><LogOut className="h-4 w-4" /> Sign out</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {user && ['owner', 'agent'].includes(user.role) && user.approvalStatus !== 'approved' && (
            <div className={cn('flex items-center gap-2 border-t px-4 py-2 text-xs sm:px-6', user.approvalStatus === 'pending' ? 'border-amber-100 bg-amber-50 text-amber-800' : 'border-rose-100 bg-rose-50 text-rose-800')}>
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {user.approvalStatus === 'pending'
                ? 'Your professional account is pending admin verification. You can explore the dashboard, but publishing and lead actions unlock after approval.'
                : 'Your professional account verification was not approved. Update your profile details and contact support.'}
            </div>
          )}
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
