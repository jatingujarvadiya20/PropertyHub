import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Clock, LogIn, RefreshCw, Settings, Wrench } from 'lucide-react';
import { LogoMark } from '../Brand';
import { Button } from '../ui/Primitives';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useAuth } from '../../context/AuthContext';
import { formatIST } from '../../lib/utils';

// Sign-in must stay reachable so a Super Admin can log in and stop maintenance.
const AUTH_ACCESS_PATHS = new Set(['/login', '/forgot-password', '/reset-password', '/verify-email']);

function useCountdown(endsAt, onDone) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000)));
  useEffect(() => {
    setSeconds(Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000)));
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000));
      setSeconds(left);
      if (left <= 0) {
        clearInterval(timer);
        onDone();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, onDone]);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MaintenanceBanner() {
  const { site, maintenance, refresh } = useSiteSettings();
  const countdown = useCountdown(maintenance.endsAt, refresh);
  return (
    <div className="sticky top-0 z-[70] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900 shadow-sm">
      <Wrench className="h-3.5 w-3.5" />
      <span>Maintenance mode is active until {formatIST(maintenance.endsAt)} IST · auto-off in {countdown}</span>
      <Link to="/dashboard/settings" className="inline-flex items-center gap-1 underline underline-offset-2"><Settings className="h-3.5 w-3.5" /> Manage</Link>
      <button type="button" onClick={refresh} className="inline-flex items-center gap-1 underline underline-offset-2"><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
      <span className="sr-only">{site.name} scheduled maintenance</span>
    </div>
  );
}

export function MaintenanceScreen() {
  const { site, contact, maintenance, refresh } = useSiteSettings();
  const countdown = useCountdown(maintenance.endsAt, refresh);
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-navy-950 px-5 py-12 text-center">
      <div className="hero-grid absolute inset-0 opacity-50" />
      <div className="absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-brand-600/20 blur-3xl" />
      <div className="relative max-w-lg">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/10">
          <LogoMark className="h-11 w-11" />
        </div>
        <span className="mt-7 inline-flex items-center gap-1.5 rounded-full border border-amber-300/20 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-300">
          <Clock className="h-3.5 w-3.5" /> Scheduled maintenance
        </span>
        <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          {site.name} will be right back
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-navy-300">{maintenance.message}</p>
        <div className="mt-7 rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur">
          <p className="text-[11px] font-bold uppercase tracking-wider text-navy-400">Expected back online</p>
          <p className="mt-1 text-lg font-bold text-white">{formatIST(maintenance.endsAt)} IST</p>
          <p className="mt-1 text-xs text-brand-300">Auto-off countdown · {countdown}</p>
        </div>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Button variant="white" icon={RefreshCw} onClick={refresh}>Check again</Button>
          <Button variant="outline" className="border-white/20 bg-white/5 text-white hover:bg-white/10" to="/login" icon={LogIn}>Super Admin sign in</Button>
          {contact.email && <Button variant="ghost" className="text-white hover:bg-white/10" onClick={() => { window.location.href = `mailto:${contact.email}`; }}>Contact support</Button>}
        </div>
        <p className="mt-5 text-[11px] text-navy-400">Only Super Admin accounts can access the site while maintenance is on.</p>
        <p className="mt-2 text-[11px] text-navy-500">This maintenance window ends automatically. No action is needed once the timer finishes.</p>
      </div>
    </div>
  );
}

export default function MaintenanceGate({ children }) {
  const { maintenance } = useSiteSettings();
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!maintenance.active) return children;
  if (user?.role === 'superadmin') {
    return (
      <>
        <MaintenanceBanner />
        {children}
      </>
    );
  }
  if (AUTH_ACCESS_PATHS.has(pathname)) return children;
  return <MaintenanceScreen />;
}
