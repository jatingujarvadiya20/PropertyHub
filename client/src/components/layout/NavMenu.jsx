import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { cn } from '../../lib/utils';
import { hasActiveNav, isNavItemActive } from '../../lib/navigation';

function useMenuController() {
  const location = useLocation();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const timer = useRef(null);
  const pointerType = useRef('mouse');
  const openedByHover = useRef(false);
  const menuId = useId();

  const show = useCallback((byHover = false) => {
    window.clearTimeout(timer.current);
    if (byHover) openedByHover.current = true;
    setMounted(true);
    timer.current = window.setTimeout(() => setOpen(true), 10);
  }, []);

  const hide = useCallback((immediate = false) => {
    openedByHover.current = false;
    window.clearTimeout(timer.current);
    setOpen(false);
    if (immediate) setMounted(false);
    else timer.current = window.setTimeout(() => setMounted(false), 260);
  }, []);

  const toggle = useCallback(() => {
    if (mounted && open) hide();
    else show();
  }, [mounted, open, hide, show]);

  const onTriggerPointerDown = useCallback((event) => {
    pointerType.current = event.pointerType || 'mouse';
  }, []);

  const onTriggerClick = useCallback((event) => {
    if (event.detail === 0 || pointerType.current !== 'mouse') {
      toggle();
      return;
    }
    if (openedByHover.current) {
      openedByHover.current = false;
      show();
      return;
    }
    toggle();
  }, [toggle, show]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    hide(true);
  }, [location.pathname, location.search, hide]);

  useEffect(() => {
    if (!mounted) return undefined;
    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) hide(true);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        hide(true);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mounted, hide]);

  useLayoutEffect(() => {
    if (!mounted || !wrapRef.current || !panelRef.current) return;
    const wrap = wrapRef.current.getBoundingClientRect();
    const panel = panelRef.current.getBoundingClientRect();
    const margin = 12;
    let left = 0;
    if (wrap.left + left + panel.width > window.innerWidth - margin) {
      left = window.innerWidth - margin - panel.width - wrap.left;
    }
    if (wrap.left + left < margin) left = margin - wrap.left;
    setOffset(left);
  }, [mounted, open]);

  const focusFirst = useCallback(() => {
    window.requestAnimationFrame(() => {
      panelRef.current?.querySelector('a, button')?.focus();
    });
  }, []);

  const onTriggerKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      show();
      focusFirst();
    }
  };

  const onPanelKeyDown = (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const focusable = [...(panelRef.current?.querySelectorAll('a, button') || [])];
    if (!focusable.length) return;
    const index = focusable.indexOf(document.activeElement);
    const next = event.key === 'ArrowDown'
      ? (index + 1) % focusable.length
      : (index <= 0 ? focusable.length - 1 : index - 1);
    event.preventDefault();
    focusable[next]?.focus();
  };

  return {
    location,
    mounted,
    open,
    offset,
    wrapRef,
    triggerRef,
    panelRef,
    menuId,
    show,
    hide,
    toggle,
    onTriggerPointerDown,
    onTriggerClick,
    focusFirst,
    onTriggerKeyDown,
    onPanelKeyDown,
  };
}

export function MenuLink({ item, onNavigate, className, showDescription = true }) {
  const location = useLocation();
  const Icon = item.icon;
  const active = item.action ? false : isNavItemActive(item.to, item.end, location);
  const Component = item.action ? 'button' : Link;
  const componentProps = item.action
    ? { type: 'button', onClick: () => { item.action(); onNavigate?.(); } }
    : { to: item.to, onClick: onNavigate };
  return (
    <Component
      {...componentProps}
      role="menuitem"
      className={cn(
        'group flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold transition',
        active ? 'bg-brand-50 text-brand-700' : 'text-navy-700 hover:bg-navy-50 hover:text-brand-700',
        className
      )}
    >
      {Icon && (
        <span className={cn(
          'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg transition',
          active ? 'bg-brand-100 text-brand-700' : 'bg-navy-50 text-navy-500 group-hover:bg-brand-50 group-hover:text-brand-600'
        )}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block leading-tight">{item.label}</span>
        {showDescription && item.description && <span className="mt-0.5 block text-[11px] font-normal leading-snug text-navy-400">{item.description}</span>}
      </span>
    </Component>
  );
}

function DropdownPanel({ controller, panelClassName, children }) {
  const { mounted, open, offset, panelRef, menuId, onPanelKeyDown } = controller;
  if (!mounted) return null;
  return (
    <div
      ref={panelRef}
      id={menuId}
      role="menu"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') controller.show(true); }}
      onKeyDown={onPanelKeyDown}
      style={{ left: offset }}
      className={cn(
        'absolute top-full z-[70] mt-2 origin-top rounded-2xl border border-navy-100 bg-white p-2 shadow-lift transition-all duration-150',
        'before:absolute before:-top-2 before:left-0 before:right-0 before:h-2 before:content-[""]',
        'pointer-events-auto w-[min(92vw,320px)]',
        open ? 'translate-y-0 scale-100 opacity-100' : '-translate-y-1 scale-[0.98] opacity-0',
        panelClassName
      )}
    >
      {children}
    </div>
  );
}

function DefaultTrigger({ label, icon: Icon, controller, active }) {
  const { open, triggerRef, menuId, onTriggerPointerDown, onTriggerClick, onTriggerKeyDown } = controller;
  return (
    <button
      ref={triggerRef}
      type="button"
      aria-haspopup="true"
      aria-expanded={open}
      aria-controls={menuId}
      onPointerDown={onTriggerPointerDown}
      onClick={onTriggerClick}
      onKeyDown={onTriggerKeyDown}
      className={cn(
        'inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[12px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
        active ? 'text-brand-700' : 'text-navy-600 hover:bg-navy-50 hover:text-navy-900'
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {label}
      <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', open && 'rotate-180')} />
    </button>
  );
}

export function NavDropdown({ label, icon, items, trigger, active, panelClassName }) {
  const controller = useMenuController();
  const { wrapRef, hide } = controller;
  const closeAndNavigate = useCallback(() => hide(), [hide]);
  return (
    <div
      ref={wrapRef}
      className="relative"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') controller.show(true); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') controller.hide(); }}
    >
      {trigger
        ? trigger({ ...controller, active })
        : <DefaultTrigger label={label} icon={icon} controller={controller} active={active} />}
      <DropdownPanel controller={controller} panelClassName={panelClassName}>
        <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-400">{label}</div>
        {items.map((item) => <MenuLink key={`${item.label}-${item.to}`} item={item} onNavigate={closeAndNavigate} />)}
      </DropdownPanel>
    </div>
  );
}

export function NavMegaMenu({ label, icon, sections, active }) {
  const controller = useMenuController();
  const { wrapRef, hide } = controller;
  const closeAndNavigate = useCallback(() => hide(), [hide]);

  return (
    <div
      ref={wrapRef}
      className="relative"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') controller.show(true); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') controller.hide(); }}
    >
      <DefaultTrigger label={label} icon={icon} controller={controller} active={active} />
      <DropdownPanel controller={controller} panelClassName="w-[min(92vw,760px)] p-4">
        <div className="grid gap-5 sm:grid-cols-3">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="mb-2 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-400">{section.title}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <MenuLink key={`${item.label}-${item.to}`} item={item} onNavigate={closeAndNavigate} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </DropdownPanel>
    </div>
  );
}

function mobileSubmenuId(label) {
  return `mobile-submenu-${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

export function MobileNavGroup({ item, expanded, onToggle, onNavigate }) {
  const location = useLocation();
  const Icon = item.icon;
  const children = item.items || item.sections?.flatMap((section) => section.items) || [];
  const active = hasActiveNav(item, location);

  if (!children.length) {
    return (
      <Link
        to={item.to}
        onClick={onNavigate}
        className={cn(
          'flex items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold transition',
          active ? 'bg-brand-50 text-brand-700' : 'text-navy-700 hover:bg-navy-50'
        )}
      >
        <span className="flex items-center gap-3">
          {Icon && <Icon className="h-4 w-4 text-navy-400" />}
          {item.label}
        </span>
        <ChevronRight className="h-4 w-4 text-navy-300" />
      </Link>
    );
  }

  const submenuId = mobileSubmenuId(item.label);
  return (
    <div>
      <button
        type="button"
        onClick={() => onToggle(item.label)}
        aria-expanded={expanded}
        aria-controls={submenuId}
        className={cn(
          'flex w-full items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold transition',
          active ? 'bg-brand-50 text-brand-700' : 'text-navy-700 hover:bg-navy-50'
        )}
      >
        <span className="flex items-center gap-3">
          {Icon && <Icon className="h-4 w-4 text-navy-400" />}
          {item.label}
        </span>
        {expanded
          ? <ChevronUp className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
          : <ChevronDown className="h-4 w-4 shrink-0 text-navy-400" aria-hidden="true" />}
      </button>
      {expanded && (
        <div id={submenuId} role="group" className="mb-2 ml-5 space-y-0.5 border-l border-navy-100 pl-3 animate-fade-in">
          {children.map((child) => (
            <MenuLink
              key={`${child.label}-${child.to}`}
              item={child}
              onNavigate={onNavigate}
              className="py-2"
              showDescription={false}
            />
          ))}
        </div>
      )}
    </div>
  );
}
