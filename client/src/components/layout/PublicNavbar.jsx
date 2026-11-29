import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown, ChevronRight, GitCompareArrows, LayoutDashboard, LogIn,
  LogOut, Menu, Plus, Search, UserPlus, X,
} from 'lucide-react';
import { Logo } from '../Brand';
import { Avatar, Button } from '../ui/Primitives';
import { NavDropdown, NavMegaMenu, MobileNavGroup } from './NavMenu';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import { cn } from '../../lib/utils';
import {
  canListProperty, getDesktopNav, getMobileNav, getProfileItems, hasActiveNav,
  listPropertyHref,
} from '../../lib/navigation';
import { ROLE_LABELS } from '../../lib/constants';

const MOBILE_MENU_ID = 'public-mobile-navigation';

export function PublicNavbar() {
  const { user, logout } = useAuth();
  const { items: compareItems } = useCompare();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const [quick, setQuick] = useState('');
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expanded, setExpanded] = useState({});
  const drawerTimer = useRef(null);
  const lastScrollY = useRef(0);
  const hamburgerRef = useRef(null);
  const asideRef = useRef(null);

  const nav = useMemo(() => getDesktopNav(user), [user]);
  const mobileNav = useMemo(() => getMobileNav(user), [user]);
  const profileItems = useMemo(
    () => [...getProfileItems(user), { label: 'Logout', icon: LogOut, action: logout }],
    [user, logout]
  );
  const listHref = listPropertyHref(user);
  const canList = canListProperty(user);

  const closeDrawer = useCallback((immediate = false) => {
    window.clearTimeout(drawerTimer.current);
    setDrawerOpen(false);
    if (immediate) setDrawerMounted(false);
    else drawerTimer.current = window.setTimeout(() => setDrawerMounted(false), 250);
  }, []);

  const openDrawer = useCallback(() => {
    window.clearTimeout(drawerTimer.current);
    setDrawerMounted(true);
    window.setTimeout(() => setDrawerOpen(true), 10);
  }, []);

  const toggleDrawer = useCallback((event) => {
    event?.preventDefault();
    if (drawerOpen) closeDrawer();
    else openDrawer();
  }, [drawerOpen, closeDrawer, openDrawer]);

  useEffect(() => {
    const onScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      const previousY = lastScrollY.current;
      setScrolled(currentY > 8);

      if (currentY <= 8 || currentY < previousY - 4) {
        setNavHidden(false);
      } else if (currentY > previousY + 4) {
        setNavHidden(true);
      }
      lastScrollY.current = currentY;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    closeDrawer(true);
    setExpanded({});
  }, [location.pathname, location.search, closeDrawer]);

  useEffect(() => () => window.clearTimeout(drawerTimer.current), []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) closeDrawer(true);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [closeDrawer]);

  useEffect(() => {
    if (!drawerMounted) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [drawerMounted]);

  useEffect(() => {
    if (!drawerMounted) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
        hamburgerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerMounted, closeDrawer]);

  useEffect(() => {
    if (!drawerMounted) return undefined;
    const onPointerDown = (event) => {
      if (hamburgerRef.current?.contains(event.target)) return;
      if (asideRef.current?.contains(event.target)) return;
      closeDrawer();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [drawerMounted, closeDrawer]);

  const submitQuick = (event) => {
    event.preventDefault();
    const query = quick.trim();
    if (!query) return;
    navigate(`/properties?q=${encodeURIComponent(query)}`);
    setQuick('');
    closeDrawer(true);
  };

  const toggleExpanded = (label) => setExpanded((state) => ({ ...state, [label]: !state[label] }));

  const searchInput = (className, placeholder = 'Search properties') => (
    <form onSubmit={submitQuick} className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
      <input
        value={quick}
        onChange={(event) => setQuick(event.target.value)}
        placeholder={placeholder}
        aria-label="Search properties"
        className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-9 pr-3 text-sm text-navy-800 placeholder:text-navy-400 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
      />
    </form>
  );

  return (
    <header
      className={cn(
        'sticky top-0 z-50 border-b bg-white/95 backdrop-blur-xl transition-[transform,box-shadow,border-color] duration-300',
        scrolled ? 'border-navy-100 shadow-soft' : 'border-transparent',
        navHidden ? '-translate-y-full' : 'translate-y-0'
      )}
    >
      <div className="container-page flex h-16 items-center gap-3">
        <div className="shrink-0">
          <Logo />
        </div>

        <nav
          className="hidden items-center gap-0.5 lg:flex lg:[&>div>button]:px-1.5 lg:[&>div>button]:text-[11px] xl:[&>div>button]:px-2.5 xl:[&>div>button]:text-[12px]"
          aria-label="Main navigation"
        >
          {nav.map((item) => {
            const active = hasActiveNav(item, location);
            if (item.sections) {
              return <NavMegaMenu key={item.label} label={item.label} icon={item.icon} sections={item.sections} active={active} />;
            }
            if (item.items) {
              return <NavDropdown key={item.label} label={item.label} icon={item.icon} items={item.items} active={active} />;
            }
            return (
              <Link
                key={item.label}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-1.5 py-2 text-[11px] font-semibold transition xl:px-2.5 xl:text-[12px]',
                  active ? 'text-brand-700' : 'text-navy-600 hover:bg-navy-50 hover:text-navy-900'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto hidden items-center gap-1.5 lg:flex">
          {searchInput('hidden 2xl:block w-44', 'Search homes…')}

          <Link
            to="/compare"
            title="Compare properties"
            aria-label={`Compare properties${compareItems.length ? `, ${compareItems.length} selected` : ''}`}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-navy-600 transition hover:bg-navy-50"
          >
            <GitCompareArrows className="h-4 w-4" />
            <span className="hidden 2xl:inline">Compare</span>
            {compareItems.length > 0 && (
              <span className="rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{compareItems.length}</span>
            )}
          </Link>

          {canList && (
            <Button
              to={listHref}
              size="sm"
              variant="soft"
              icon={Plus}
              className="hidden whitespace-nowrap lg:inline-flex"
            >
              <span className="hidden 2xl:inline">List Your Property</span>
              <span className="2xl:hidden">List property</span>
            </Button>
          )}

          {user ? (
            <>
              <NavDropdown
                label={user.name}
                trigger={({ triggerRef, menuId, onTriggerPointerDown, onTriggerClick, onTriggerKeyDown, open }) => (
                  <button
                    ref={triggerRef}
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={open}
                    aria-controls={menuId}
                    aria-label="Open profile menu"
                    onPointerDown={onTriggerPointerDown}
                    onClick={onTriggerClick}
                    onKeyDown={onTriggerKeyDown}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-1.5 text-navy-600 transition hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  >
                    <Avatar user={user} size="xs" />
                    <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
                  </button>
                )}
                items={profileItems}
                panelClassName="w-[min(92vw,260px)]"
              />
              <Button
                to="/dashboard"
                size="sm"
                icon={LayoutDashboard}
                aria-label="Dashboard"
                className="hidden sm:inline-flex"
              >
                <span className="hidden xl:inline">Dashboard</span>
              </Button>
            </>
          ) : (
            <>
              <Button to="/login" variant="ghost" size="sm" icon={LogIn}>Login</Button>
              <Button to="/register" size="sm" icon={UserPlus}>Register</Button>
            </>
          )}
        </div>

        <button
          ref={hamburgerRef}
          type="button"
          onClick={toggleDrawer}
          className="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-lg text-navy-700 transition hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 lg:ml-0 lg:hidden"
          aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={drawerOpen}
          aria-controls={MOBILE_MENU_ID}
        >
          {drawerOpen
            ? <X className="h-5 w-5" aria-hidden="true" />
            : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {drawerMounted && createPortal(
        <div className="fixed inset-0 z-[120] lg:hidden">
          <div
            className={cn(
              'absolute inset-x-0 bottom-0 top-16 bg-navy-950/50 backdrop-blur-sm transition-opacity duration-200',
              drawerOpen ? 'opacity-100' : 'opacity-0'
            )}
            onClick={() => closeDrawer()}
            aria-hidden="true"
          />
          <aside
            ref={asideRef}
            id={MOBILE_MENU_ID}
            className={cn(
              'absolute bottom-0 right-0 top-16 flex h-[calc(100dvh-4rem)] w-full max-w-[380px] flex-col bg-white shadow-lift transition-transform duration-300 ease-out',
              drawerOpen ? 'translate-x-0' : 'translate-x-full'
            )}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-navy-100 px-4">
              <div onClick={() => closeDrawer()}>
                <Logo />
              </div>
              <button
                type="button"
                onClick={() => closeDrawer()}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-navy-500 transition hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {searchInput('mb-3')}

              <Link
                to="/properties"
                onClick={() => closeDrawer()}
                className="mb-3 flex items-center gap-3 rounded-xl bg-navy-50 px-3 py-2.5 text-sm font-semibold text-navy-700 transition hover:bg-brand-50 hover:text-brand-700"
              >
                <Search className="h-4 w-4 text-navy-400" aria-hidden="true" />
                Search Properties
                <ChevronRight className="ml-auto h-4 w-4 text-navy-300" aria-hidden="true" />
              </Link>

              <nav className="space-y-0.5" aria-label="Mobile navigation">
                {mobileNav.map((item) => (
                  <MobileNavGroup
                    key={item.label}
                    item={item}
                    expanded={Boolean(expanded[item.label])}
                    onToggle={toggleExpanded}
                    onNavigate={() => closeDrawer()}
                  />
                ))}
              </nav>

              <div className="mt-4 border-t border-navy-100 pt-3">
                <Link
                  to="/compare"
                  onClick={() => closeDrawer()}
                  className="flex items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold text-navy-700 transition hover:bg-navy-50"
                >
                  <span className="flex items-center gap-3">
                    <GitCompareArrows className="h-4 w-4 text-navy-400" aria-hidden="true" />
                    Compare Properties
                  </span>
                  <span className="flex items-center gap-2">
                    {compareItems.length > 0 && (
                      <span className="rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{compareItems.length}</span>
                    )}
                    <ChevronRight className="h-4 w-4 text-navy-300" aria-hidden="true" />
                  </span>
                </Link>
              </div>

              <div className="mt-4 space-y-2 border-t border-navy-100 pt-4">
                {canList && (
                  <Button to={listHref} fullWidth icon={Plus} onClick={() => closeDrawer()}>
                    List Your Property
                  </Button>
                )}
                {user ? (
                  <>
                    <div className="flex items-center gap-3 rounded-xl bg-navy-50 px-3 py-3">
                      <Avatar user={user} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-navy-900">{user.name}</p>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">{ROLE_LABELS[user.role] || user.role}</p>
                      </div>
                    </div>
                    <div className="grid gap-0.5">
                      {profileItems.map((item) => (
                        <MobileProfileLink key={item.label} item={item} onNavigate={() => closeDrawer()} />
                      ))}
                    </div>
                    <Button to="/dashboard" fullWidth icon={LayoutDashboard} onClick={() => closeDrawer()}>
                      Dashboard
                    </Button>
                  </>
                ) : (
                  <div>
                    <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wide text-navy-400">Login / Register</p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button to="/login" variant="outline" fullWidth icon={LogIn} onClick={() => closeDrawer()}>Login</Button>
                      <Button to="/register" fullWidth icon={UserPlus} onClick={() => closeDrawer()}>Register</Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>,
        document.body
      )}
    </header>
  );
}

function MobileProfileLink({ item, onNavigate }) {
  const Icon = item.icon;
  if (item.action) {
    return (
      <button
        type="button"
        onClick={() => { item.action(); onNavigate(); }}
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-navy-700 transition hover:bg-navy-50"
      >
        {Icon && <Icon className="h-4 w-4 text-navy-400" aria-hidden="true" />}
        {item.label}
      </button>
    );
  }
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-navy-700 transition hover:bg-navy-50"
    >
      {Icon && <Icon className="h-4 w-4 text-navy-400" aria-hidden="true" />}
      {item.label}
    </Link>
  );
}
