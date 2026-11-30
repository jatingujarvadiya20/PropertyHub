import { Link } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, ShieldCheck, Sparkles, Building2, KeyRound } from 'lucide-react';
import { Logo } from '../../components/Brand';
import { useSiteSettings } from '../../context/SiteSettingsContext';

const HIGHLIGHTS = [
  { icon: BadgeCheck, title: 'Verified people & listings', text: 'Every owner, agent and property passes moderation before going live.' },
  { icon: ShieldCheck, title: 'Secure digital agreements', text: 'E-sign leases, store documents and activate tenancy in one flow.' },
  { icon: Sparkles, title: 'AI-assisted decisions', text: 'Natural-language search, rent estimates and smart recommendations.' },
];

export function AuthShell({ title, subtitle, children, footer, badge }) {
  const { site, contact } = useSiteSettings();
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-950 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="hero-grid absolute inset-0 opacity-70" />
        <div className="absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-brand-600/25 blur-3xl" />
        <div className="absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative">
          <Logo dark />
          <div className="mt-16 max-w-md">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-brand-200">
              <KeyRound className="h-3 w-3" /> {site.tagline}
            </span>
            <h2 className="mt-5 font-display text-[38px] font-extrabold leading-[1.1] tracking-tight text-white">
              One platform for every side of the property journey.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-navy-300">{site.description}</p>
          </div>
        </div>
        <div className="relative mt-10 space-y-4">
          {HIGHLIGHTS.map((h) => (
            <div key={h.title} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600/20 text-brand-300">
                <h.icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">{h.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-navy-400">{h.text}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="relative mt-10 flex items-center gap-3 border-t border-white/10 pt-6">
          <span className="flex -space-x-2">
            {['AR', 'RM', 'PS', 'AK'].map((i, idx) => (
              <span key={i} className={`grid h-8 w-8 place-items-center rounded-full border-2 border-navy-950 text-[10px] font-bold text-white ${['bg-brand-600', 'bg-emerald-600', 'bg-violet-600', 'bg-amber-600'][idx]}`}>{i}</span>
            ))}
          </span>
          <p className="text-xs text-navy-400">Trusted by owners, agents and customers across 8 cities.</p>
        </div>
      </div>

      <div className="flex min-h-screen flex-col bg-[#f9fbff]">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8">
          <div className="lg:hidden"><Logo /></div>
          <Link to="/" className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-navy-500 hover:text-navy-900">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to website
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-[430px] animate-fade-up">
            {badge}
            <h1 className="font-display text-[28px] font-extrabold tracking-tight text-navy-900">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-navy-500">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-6 text-center text-sm text-navy-500">{footer}</div>}
          </div>
        </div>
        <p className="px-5 pb-6 text-center text-[11px] text-navy-400">
          © {new Date().getFullYear()} {site.name} · <a href={`mailto:${contact.email}`} className="hover:text-navy-600">{contact.email}</a> · <Link to="/about" className="hover:text-navy-600">Terms</Link> · <Link to="/about" className="hover:text-navy-600">Privacy</Link>
        </p>
      </div>
    </div>
  );
}

export function DemoCredentials({ onPick }) {
  const accounts = [
    { role: 'Super Admin', email: 'admin@propertyhub.dev' },
    { role: 'Owner', email: 'owner@propertyhub.dev' },
    { role: 'Agent', email: 'agent@propertyhub.dev' },
    { role: 'Customer', email: 'customer@propertyhub.dev' },
    { role: 'Staff', email: 'staff@propertyhub.dev' },
  ];
  return (
    <div className="rounded-xl border border-dashed border-navy-200 bg-white/70 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-500">
        <Building2 className="h-3.5 w-3.5" /> Demo accounts · password PropertyHub@123
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {accounts.map((a) => (
          <button
            key={a.email}
            type="button"
            onClick={() => onPick(a.email)}
            className="rounded-lg border border-navy-200 bg-white px-2 py-1 text-[11px] font-semibold text-navy-600 transition hover:border-brand-300 hover:text-brand-700"
          >
            {a.role}
          </button>
        ))}
      </div>
    </div>
  );
}

export default AuthShell;
