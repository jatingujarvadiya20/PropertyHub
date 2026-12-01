import { Link } from 'react-router-dom';
import {
  Building2, ShieldCheck, Sparkles, Users, Target, HeartHandshake, CheckCircle2, ArrowRight,
  MapPin, FileSignature, Wallet, Wrench, BarChart3, Lock,
} from 'lucide-react';
import { Button, SectionTitle, Badge } from '../../components/ui/Primitives';
import { useSiteSettings } from '../../context/SiteSettingsContext';

const VALUES = [
  { icon: ShieldCheck, title: 'Trust by default', text: 'Every owner, agent and listing is reviewed. Signatures, payments and maintenance are logged for full traceability.' },
  { icon: Sparkles, title: 'Intelligence, not noise', text: 'AI-assisted search, rent estimation and recommendations that explain themselves instead of hiding behind a black box.' },
  { icon: HeartHandshake, title: 'Designed for both sides', text: 'Owners get control and clarity. Customers get speed and fairness. Agents get a pipeline that does not leak.' },
  { icon: Lock, title: 'Secure by design', text: 'JWT sessions, refresh-token rotation, hashed passwords, rate limiting, input validation and audited admin actions.' },
];

const MODULES = [
  { icon: Building2, title: 'Marketplace', text: 'Verified listings with maps, filters, favourites, comparison and QR sharing.' },
  { icon: FileSignature, title: 'Digital agreements', text: 'Draft, e-sign and activate leases with PDF copies and renewal history.' },
  { icon: Wallet, title: 'Payments', text: 'Rent, deposits and late fees with gateway verification, receipts and refunds.' },
  { icon: Wrench, title: 'Maintenance', text: 'Tickets, priorities, staff assignment, completion evidence and owner approval.' },
  { icon: BarChart3, title: 'Analytics', text: 'Role dashboards plus CSV and PDF reports for income, occupancy and performance.' },
  { icon: Users, title: 'Five roles', text: 'Super Admin, Owner, Agent, Customer and Staff — each with a focused workspace.' },
];

const TIMELINE = [
  { year: '2021', title: 'The idea', text: 'The platform started as an internal tool for a Mumbai property manager drowning in spreadsheets and WhatsApp receipts.' },
  { year: '2023', title: 'One workflow', text: 'Listings, applications, agreements and rent collection were unified into a single auditable pipeline.' },
  { year: '2024', title: 'Marketplace launch', text: 'The platform opened to owners, agents and customers across eight Indian cities.' },
  { year: '2026', title: 'Smart realty OS', text: 'AI search, digital signatures, maintenance SLAs and portfolio analytics became standard for every account.' },
];

export default function AboutPage() {
  const { site } = useSiteSettings();
  return (
    <div>
      <section className="relative overflow-hidden bg-navy-950">
        <div className="hero-grid absolute inset-0 opacity-60" />
        <div className="absolute -left-32 top-0 h-80 w-80 rounded-full bg-brand-600/25 blur-3xl" />
        <div className="container-page relative py-20">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-brand-200">
              <Target className="h-3.5 w-3.5" /> About {site.name}
            </span>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-tight text-white sm:text-5xl">
              Real estate should feel less like paperwork and more like progress.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-navy-300">{site.description}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button to="/properties" variant="white" iconRight={ArrowRight}>Explore properties</Button>
              <Button to="/contact" variant="ghost" className="text-white hover:bg-white/10">Talk to us</Button>
            </div>
          </div>
          <div className="mt-14 grid grid-cols-2 gap-4 border-t border-white/10 pt-8 sm:grid-cols-4">
            {[
              { label: 'Properties listed', value: '15+' },
              { label: 'Cities covered', value: '8' },
              { label: 'Role-based dashboards', value: '5' },
              { label: 'Audited workflows', value: '100%' },
            ].map((s) => (
              <div key={s.label}>
                <p className="font-display text-2xl font-extrabold text-white sm:text-3xl">{s.value}</p>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-navy-400">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <Badge tone="blue">Our mission</Badge>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight text-navy-900">
              Make every property transaction verifiable, digital and fair.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-navy-600">
              Renters should not have to chase receipts. Owners should not have to guess who paid. Agents should not lose leads in a spreadsheet. Maintenance staff should not arrive without context.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-navy-600">
              We build the connective tissue: a shared record of listings, applications, agreements, payments and service requests, with the right permissions for each person involved.
            </p>
            <div className="mt-6 space-y-2.5">
              {['Verified listings and professional accounts', 'Digital leases with tamper-evident audit trails', 'Secure payments with instant receipts', 'Real-time notifications and chat'].map((p) => (
                <p key={p} className="flex items-start gap-2 text-sm text-navy-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {p}
                </p>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {VALUES.map((v) => (
              <div key={v.title} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><v.icon className="h-5 w-5" /></span>
                <h3 className="mt-3 text-sm font-bold text-navy-900">{v.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-navy-500">{v.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="container-page">
          <SectionTitle title="Everything in one ecosystem" description="Six modules that replace a dozen disconnected tools." />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m) => (
              <div key={m.title} className="group rounded-2xl border border-navy-100 bg-[#f9fbff] p-5 transition hover:border-brand-200 hover:shadow-card">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-brand-300 transition group-hover:scale-105"><m.icon className="h-5 w-5" /></span>
                <h3 className="mt-3 text-sm font-bold text-navy-900">{m.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-navy-500">{m.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <SectionTitle title="How we got here" description="A small team obsessed with removing friction from property." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TIMELINE.map((t, i) => (
            <div key={t.year} className="relative rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
              <span className="absolute right-4 top-4 font-display text-2xl font-extrabold text-navy-100">0{i + 1}</span>
              <p className="text-xs font-bold uppercase tracking-wide text-brand-600">{t.year}</p>
              <h3 className="mt-1 text-sm font-bold text-navy-900">{t.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-navy-500">{t.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 px-6 py-12 text-center shadow-lift sm:px-12">
          <div className="dot-grid absolute inset-0 opacity-10" />
          <div className="relative mx-auto max-w-2xl">
            <MapPin className="mx-auto h-8 w-8 text-white/80" />
            <h2 className="mt-3 font-display text-3xl font-extrabold text-white">Built in Ahmedabad(Gujarat). Designed for every Indian city.</h2>
            <p className="mt-3 text-sm leading-relaxed text-brand-50/90">
              We are remote-friendly, customer-obsessed and always happy to hear how we can make your property workflow simpler.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button to="/contact" variant="white" size="lg" iconRight={ArrowRight}>Contact the team</Button>
              <Button to="/properties" variant="ghost" size="lg" className="text-white hover:bg-white/10">Browse listings</Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
