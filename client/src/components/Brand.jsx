import { Link } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { useSiteSettings } from '../context/SiteSettingsContext';

export function LogoMark({ className }) {
  return (
    <span className={cn('grid place-items-center rounded-xl bg-navy-900 text-white shadow-sm', className)}>
      <svg viewBox="0 0 32 32" fill="none" className="h-5 w-5">
        <path d="M6 24V12.6L16 5l10 7.6V24a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z" fill="currentColor" opacity="0.22" />
        <path d="M11 26V17h10v9" stroke="#60a5fa" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 24V12.6L16 5l10 7.6V24" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24.5" cy="8.5" r="3" fill="#60a5fa" />
      </svg>
    </span>
  );
}

function BrandName({ name, dark = false, compact = false }) {
  const words = String(name || 'PropertyHub').replace(/([a-z\d])([A-Z])/g, '$1 $2').trim().split(/\s+/);
  const accent = words.length > 1 ? words.pop() : '';
  const base = words.join(' ');
  return (
    <span className={cn('font-display text-[19px] font-extrabold tracking-tight', dark ? 'text-white' : 'text-navy-900')}>
      {base && `${base} `}
      <span className={dark ? 'text-brand-400' : 'text-brand-600'}>{accent || (name || 'PropertyHub')}</span>
    </span>
  );
}

export function Logo({ dark = false, compact = false, className }) {
  const { site } = useSiteSettings();
  return (
    <Link to="/" className={cn('inline-flex items-center gap-2.5', className)} aria-label={`${site.name} home`}>
      <LogoMark />
      {!compact && <BrandName name={site.name} dark={dark} compact={compact} />}
    </Link>
  );
}

export function DashboardBrand({ className }) {
  const { site } = useSiteSettings();
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark className="h-9 w-9" />
      <div className="leading-none">
        <p className="font-display text-[17px] font-extrabold tracking-tight text-white">
          {String(site.name || 'PropertyHub').replace(/([a-z\d])([A-Z])/g, '$1 $2')}
        </p>
        <p className="mt-1 truncate text-[9px] font-semibold uppercase tracking-[0.18em] text-navy-400">{site.tagline}</p>
      </div>
    </div>
  );
}

export function PropertyPlaceholder({ className }) {
  const { site } = useSiteSettings();
  return (
    <div className={cn('flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-navy-100 via-navy-50 to-brand-50 text-navy-300', className)}>
      <Building2 className="h-10 w-10" />
      <span className="text-[10px] font-semibold uppercase tracking-wider text-navy-400">{site.name}</span>
    </div>
  );
}
