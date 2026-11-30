import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, MapPin, ArrowRight, Sparkles, ShieldCheck, Wallet, FileSignature, Wrench,
  Building2, Home, Landmark, Store, TrendingUp, Star, CheckCircle2, Users, CalendarCheck,
  BedDouble, Bath, Maximize, ChevronRight, Calculator, Quote, BadgeCheck,
} from 'lucide-react';
import api from '../../lib/api';
import { connectSocket } from '../../lib/socket';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { PropertyCard, PropertyCardSkeleton } from '../../components/property/PropertyCard';
import { Button, Badge, SectionTitle, Input, Select, StarRating, Alert } from '../../components/ui/Primitives';
import { CITIES, CATEGORIES, PROPERTY_TYPES } from '../../lib/constants';
import { formatINR, getCover, cn } from '../../lib/utils';

const CATEGORY_CARDS = [
  { type: 'apartment', label: 'Apartments', icon: Building2, tone: 'bg-brand-50 text-brand-600', copy: 'City living, amenities & security' },
  { type: 'villa', label: 'Villas', icon: Home, tone: 'bg-emerald-50 text-emerald-600', copy: 'Private homes with space to breathe' },
  { type: 'pg', label: 'PG & Co-living', icon: BedDouble, tone: 'bg-rose-50 text-rose-600', copy: 'Flexible rooms with shared comforts' },
  { type: 'plot', label: 'Plots & land', icon: Landmark, tone: 'bg-amber-50 text-amber-600', copy: 'Build your own address' },
  { type: 'commercial', label: 'Commercial', icon: Store, tone: 'bg-violet-50 text-violet-600', copy: 'Offices, retail & workspaces' },
];

const STEPS = [
  { icon: Search, title: 'Discover verified homes', text: 'Filter by city, budget, layout and amenities. Every listing is moderated before it goes live.' },
  { icon: CalendarCheck, title: 'Visit & apply online', text: 'Book a visit, submit a rental application and track its status in real time.' },
  { icon: FileSignature, title: 'Sign digitally', text: 'Review the lease, e-sign from your dashboard and activate the tenancy instantly.' },
  { icon: Wallet, title: 'Pay rent & manage', text: 'Pay securely, download receipts, raise maintenance tickets and renew with one click.' },
];

const ROLE_FEATURES = [
  { icon: Building2, role: 'For owners', title: 'A calm command centre for your portfolio', points: ['Approve customers and e-sign leases', 'Track rent, dues and late fees', 'Assign maintenance with SLAs', 'Income, occupancy and tax-ready reports'] },
  { icon: TrendingUp, role: 'For agents', title: 'Turn leads into signed deals', points: ['Verified listing workspace', 'Lead pipeline and visit calendar', 'Application and agreement handling', 'Brokerage and performance reports'] },
  { icon: Users, role: 'For customers', title: 'Rent without the paperwork chaos', points: ['One dashboard for lease and rent', 'Online payments and receipts', 'Maintenance requests with updates', 'Renew or extend in a few clicks'] },
  { icon: Wrench, role: 'For staff', title: 'Clear work orders, every day', points: ['Assigned jobs with priorities', 'Photo evidence and completion notes', 'Owner approvals and ratings', 'Simple mobile-first workflow'] },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { site } = useSiteSettings();
  const [highlights, setHighlights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('rent');
  const [city, setCity] = useState('');
  const [estimate, setEstimate] = useState({ city: 'Mumbai', type: 'apartment', area: 1100, bedrooms: 2, furnishing: 'semi_furnished' });
  const [estimateResult, setEstimateResult] = useState(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/properties/highlights');
      setHighlights(res.data.data);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Public counters follow real owner/admin/staff updates without a page reload.
  useEffect(() => {
    const socket = connectSocket({ anonymous: true });
    if (!socket) return undefined;
    const onStatsUpdated = () => load({ silent: true });
    socket.on('stats:updated', onStatsUpdated);
    return () => socket.off('stats:updated', onStatsUpdated);
  }, [load, user]);

  const featured = highlights?.featured?.length ? highlights.featured : highlights?.recent || [];
  const stats = highlights?.stats;

  const submitSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (city) params.set('city', city);
    if (category) params.set('category', category);
    navigate(`/properties?${params.toString()}`);
  };

  const runEstimate = async () => {
    setEstimating(true);
    setEstimateError('');
    try {
      const res = await api.post('/ai/estimate-rent', { ...estimate, amenities: [] });
      setEstimateResult(res.data.data);
    } catch (err) {
      setEstimateError(err.message);
    } finally {
      setEstimating(false);
    }
  };

  const cities = useMemo(() => (stats?.cityNames?.length ? stats.cityNames : CITIES).slice(0, 8), [stats]);

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden bg-navy-950">
        <div className="hero-grid absolute inset-0 opacity-60" />
        <div className="absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-brand-600/25 blur-3xl" />
        <div className="absolute -right-32 bottom-0 h-[360px] w-[360px] rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="container-page relative pb-16 pt-14 sm:pb-20 sm:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-brand-200 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" /> {site.tagline}
              </span>
              <h1 className="mt-5 font-display text-[38px] font-extrabold leading-[1.06] tracking-tight text-white sm:text-[52px] lg:text-[56px]">
                Find a place you'll<br />
                <span className="bg-gradient-to-r from-brand-300 via-brand-400 to-cyan-300 bg-clip-text text-transparent">love coming home to.</span>
              </h1>
              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-navy-300 sm:text-base">{site.description}</p>

              <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.07] p-2.5 shadow-lift backdrop-blur-xl">
                <div className="mb-2 flex gap-1 px-1">
                  {[{ v: 'rent', l: 'Rent' }, { v: 'sale', l: 'Buy' }, { v: 'commercial', l: 'Commercial' }].map((t) => (
                    <button
                      key={t.v}
                      type="button"
                      onClick={() => setCategory(t.v)}
                      className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold transition', category === t.v ? 'bg-white text-navy-900' : 'text-navy-300 hover:text-white')}
                    >
                      {t.l}
                    </button>
                  ))}
                </div>
                <form onSubmit={submitSearch} className="grid gap-2 sm:grid-cols-[1.5fr_1fr_auto]">
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Try “2 BHK near Powai under 60k”"
                      className="h-11 w-full rounded-xl border border-white/10 bg-white/95 pl-10 pr-3 text-sm text-navy-900 placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-brand-400/50"
                    />
                  </div>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                    <select value={city} onChange={(e) => setCity(e.target.value)} className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-white/95 pl-10 pr-3 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-brand-400/50">
                      <option value="">Any city</option>
                      {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <Button type="submit" size="lg" icon={Search} className="h-11">Search</Button>
                </form>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1 text-[10px] text-navy-400">
                  <span className="font-semibold text-navy-300">Popular:</span>
                  {['Bandra', 'Powai', 'Koramangala', 'Whitefield', 'Baner'].map((p) => (
                    <button key={p} type="button" onClick={() => navigate(`/properties?q=${encodeURIComponent(p)}`)} className="rounded-full border border-white/10 px-2 py-0.5 hover:border-brand-400/50 hover:text-white">
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-medium text-navy-400">
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Admin-verified listings</span>
                <span className="inline-flex items-center gap-1.5"><FileSignature className="h-3.5 w-3.5 text-brand-300" /> Digital lease signing</span>
                <span className="inline-flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5 text-amber-300" /> Secure payments</span>
              </div>
            </div>

            <div className="relative hidden lg:block">
              <div className="absolute -right-4 -top-6 h-40 w-40 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-sm" />
              <div className="relative ml-auto w-[92%] animate-fade-up" style={{ animationDelay: '120ms' }}>
                <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-2 shadow-lift backdrop-blur-sm">
                  {featured[0] ? (
                    <div className="relative overflow-hidden rounded-2xl">
                      <img src={getCover(featured[0])} alt={featured[0].title} className="h-[330px] w-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/90 via-navy-950/30 to-transparent p-5 pt-16">
                        <div className="flex items-end justify-between gap-3">
                          <div>
                            <Badge tone="emerald" size="sm" dot className="mb-2 bg-emerald-500/90 text-white ring-0">Available now</Badge>
                            <p className="font-display text-lg font-bold leading-tight text-white">{featured[0].title}</p>
                            <p className="mt-1 flex items-center gap-1 text-xs text-white/70"><MapPin className="h-3.5 w-3.5" /> {featured[0].address?.city}, {featured[0].address?.state}</p>
                          </div>
                          <p className="shrink-0 rounded-xl bg-white/95 px-3 py-2 font-display text-sm font-extrabold text-navy-900">
                            {formatINR(featured[0].rent || featured[0].price, { compact: true })}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="h-[330px] animate-pulse rounded-2xl bg-white/10" />
                  )}
                </div>

                <div className="absolute -left-8 bottom-16 w-52 rounded-2xl border border-navy-100 bg-white p-3.5 shadow-lift">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-4 w-4" /></span>
                    <div>
                      <p className="text-[11px] font-bold text-navy-900">Rent payment received</p>
                      <p className="text-[10px] text-navy-400">Receipt generated instantly</p>
                    </div>
                  </div>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-navy-100"><div className="h-full w-[82%] rounded-full bg-emerald-500" /></div>
                  <p className="mt-1.5 text-[10px] font-medium text-emerald-600">82% of this month's rent collected</p>
                </div>

                <div className="absolute -right-5 top-24 rounded-2xl border border-navy-100 bg-white px-3.5 py-3 shadow-lift">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-400">Portfolio occupancy</p>
                  <p className="font-display text-xl font-extrabold text-navy-900">94.2%</p>
                  <p className="text-[10px] font-semibold text-emerald-600">+3.4% this quarter</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-2 gap-4 border-t border-white/10 pt-8 sm:grid-cols-4">
            {[
              { label: 'Verified listings', value: stats?.properties, suffix: '+' },
              { label: 'Cities covered', value: stats?.cities, suffix: '' },
              { label: 'Active leases', value: stats?.activeRentals, suffix: '+' },
              { label: 'Average rating', value: stats?.rating, suffix: '/5' },
            ].map((s) => (
              <div key={s.label}>
                <p className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                  {s.value !== undefined ? Number(s.value).toLocaleString('en-IN') : '—'}<span className="text-brand-400">{s.suffix}</span>
                </p>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-navy-400">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="container-page -mt-8 relative z-10">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {CATEGORY_CARDS.map((c) => (
            <Link
              key={c.type}
              to={c.type === 'pg' ? '/pg' : `/properties?type=${c.type === 'commercial' ? 'office' : c.type}`}
              className="group flex items-center gap-3 rounded-2xl border border-navy-100 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
            >
              <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl transition group-hover:scale-105', c.tone)}>
                <c.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-navy-900">{c.label}</p>
                <p className="truncate text-[11px] text-navy-500">{c.copy}</p>
              </div>
              <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED */}
      <section className="container-page mt-16">
        <SectionTitle
          title="Featured properties, hand-picked"
          description="Apartments, villas, plots, commercial spaces and PG rooms from verified owners and agents."
          action={<Button to="/properties?sort=popular" variant="outline" size="sm" iconRight={ArrowRight}>View all properties</Button>}
        />
        {error && <Alert tone="error" className="mb-4">{error}</Alert>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {loading
            ? Array.from({ length: 3 }).map((_, i) => <PropertyCardSkeleton key={i} />)
            : featured.slice(0, 6).map((p) => <PropertyCard key={p._id} property={p} />)}
        </div>
      </section>

      {/* AI / ESTIMATOR */}
      <section className="container-page mt-20">
        <div className="relative overflow-hidden rounded-3xl bg-navy-950 p-6 sm:p-10">
          <div className="hero-grid absolute inset-0 opacity-50" />
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-600/25 blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/15 px-3 py-1 text-[11px] font-bold text-brand-300"><Sparkles className="h-3.5 w-3.5" /> PropertyHub Intelligence</span>
              <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight text-white sm:text-[34px]">
                Know what your home is worth — in seconds.
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-navy-300">
                Our rent estimator blends live marketplace comparables with local demand signals. When an AI provider key is configured it uses a language model; otherwise a transparent local model runs the numbers.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-3 text-xs text-navy-300 sm:grid-cols-3">
                {['Comparable listings', 'Locality demand', 'Furnishing uplift', 'Amenity scoring', 'Transparent range', 'No sign-up needed'].map((f) => (
                  <span key={f} className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> {f}</span>
                ))}
              </div>
              <Button to="/dashboard/assistant" variant="white" className="mt-6" icon={Sparkles}>Open the AI assistant</Button>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white p-5 shadow-lift">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><Calculator className="h-4 w-4" /></span>
                <div>
                  <p className="text-sm font-bold text-navy-900">Rent estimator</p>
                  <p className="text-[11px] text-navy-500">Indicative monthly rent for your property</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select label="City" value={estimate.city} onChange={(e) => setEstimate({ ...estimate, city: e.target.value })} options={CITIES.map((c) => ({ value: c, label: c }))} />
                <Select label="Type" value={estimate.type} onChange={(e) => setEstimate({ ...estimate, type: e.target.value })} options={PROPERTY_TYPES} />
                <Input label="Area (sqft)" type="number" value={estimate.area} onChange={(e) => setEstimate({ ...estimate, area: e.target.value })} />
                <Select label="Bedrooms" value={estimate.bedrooms} onChange={(e) => setEstimate({ ...estimate, bedrooms: e.target.value })} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n} BHK` }))} />
              </div>
              <Button className="mt-4" fullWidth onClick={runEstimate} loading={estimating} icon={Sparkles}>Estimate my rent</Button>
              {estimating && <p role="status" className="mt-2 text-xs font-medium text-brand-700">Comparing live rentals in {estimate.city}…</p>}
              {estimateError && <p className="mt-2 text-xs text-rose-600">{estimateError}</p>}
              {estimateResult && (
                <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/60 p-4 animate-fade-in">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700">Estimated monthly rent</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-navy-900">
                    {formatINR(estimateResult.estimate)}
                    <span className="ml-1 text-xs font-semibold text-navy-500">/mo</span>
                  </p>
                  <p className="mt-1 text-[11px] text-navy-500">
                    Likely range {formatINR(estimateResult.range?.low)} – {formatINR(estimateResult.range?.high)}
                    {estimateResult.confidence ? ` · ${Math.round(estimateResult.confidence * 100)}% confidence` : ''}
                  </p>
                  {estimateResult.factors?.length > 0 && (
                    <ul className="mt-2 space-y-1 text-[11px] text-navy-600">
                      {estimateResult.factors.slice(0, 3).map((f, i) => {
                        const label = typeof f === 'string' ? f : [f?.label, f?.impact].filter(Boolean).join(': ');
                        return <li key={i} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" /><span>{label}</span></li>;
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="container-page mt-20">
        <SectionTitle title="From first search to signed lease" description="A single, auditable flow that keeps everyone on the same page." action={<Button to="/properties" size="sm" variant="soft" iconRight={ArrowRight}>Start exploring</Button>} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="relative rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
              <span className="absolute right-4 top-4 font-display text-3xl font-extrabold text-navy-100">0{i + 1}</span>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-brand-300"><s.icon className="h-4 w-4" /></span>
              <h3 className="mt-4 text-sm font-bold text-navy-900">{s.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-navy-500">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CITIES */}
      <section className="container-page mt-20">
        <SectionTitle title="Explore by city" description="Where PropertyHub is helping people move, lease and invest." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cities.map((city) => (
            <Link key={city} to={`/properties?city=${encodeURIComponent(city)}`} className="group relative overflow-hidden rounded-2xl border border-navy-100 bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900"><MapPin className="h-4 w-4 text-brand-500" /> {city}</p>
                  <p className="mt-1 text-xs text-navy-500">Apartments, villas & commercial</p>
                </div>
                <ArrowRight className="h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ROLES */}
      <section className="container-page mt-20">
        <SectionTitle title="Built for every side of the deal" description="Role-specific dashboards with exactly the tools each person needs." />
        <div className="grid gap-4 md:grid-cols-2">
          {ROLE_FEATURES.map((r) => (
            <div key={r.role} className="group rounded-2xl border border-navy-100 bg-white p-6 shadow-soft transition hover:border-brand-200 hover:shadow-card">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><r.icon className="h-5 w-5" /></span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-brand-600">{r.role}</p>
                  <h3 className="font-display text-base font-extrabold text-navy-900">{r.title}</h3>
                </div>
              </div>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {r.points.map((p) => (
                  <li key={p} className="flex items-start gap-1.5 text-xs text-navy-600"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> {p}</li>
                ))}
              </ul>
              <Link to="/register" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700">
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="container-page mt-20">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { quote: 'I signed my Bandra lease from my phone and paid the first month rent the same evening. The receipt and agreement were in my dashboard instantly.', name: 'Neha Verma', role: 'Customer, Mumbai', rating: 5 },
            { quote: 'The owner dashboard gives me exactly what I need — who paid, who is late, which ticket needs approval. My accountant loves the reports.', name: 'Rohan Mehta', role: 'Owner, Mehta Estates', rating: 5 },
            { quote: 'Leads, visits and agreements live in one pipeline. My conversion rate went up because nothing falls through the cracks.', name: 'Aarav Kapoor', role: 'Agent, Mumbai', rating: 5 },
          ].map((t) => (
            <div key={t.name} className="rounded-2xl border border-navy-100 bg-white p-6 shadow-soft">
              <Quote className="h-6 w-6 text-brand-200" />
              <p className="mt-3 text-sm leading-relaxed text-navy-700">“{t.quote}”</p>
              <div className="mt-5 flex items-center gap-3 border-t border-navy-100 pt-4">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white">{t.name.split(' ').map((n) => n[0]).join('')}</span>
                <div>
                  <p className="flex items-center gap-1 text-xs font-bold text-navy-900">{t.name} <BadgeCheck className="h-3.5 w-3.5 text-brand-500" /></p>
                  <p className="text-[10px] text-navy-500">{t.role}</p>
                </div>
                <StarRating value={t.rating} className="ml-auto" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container-page mt-20">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 px-6 py-12 text-center shadow-lift sm:px-12">
          <div className="dot-grid absolute inset-0 opacity-10" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl">Your next chapter starts with a smarter search.</h2>
            <p className="mt-3 text-sm leading-relaxed text-brand-50/90">Create a free account to save homes, book visits, apply online and manage your rental end to end.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {user ? (
                <Button to="/dashboard" variant="white" size="lg" iconRight={ArrowRight}>Go to my dashboard</Button>
              ) : (
                <>
                  <Button to="/register" variant="white" size="lg" iconRight={ArrowRight}>Create free account</Button>
                  <Button to="/properties" variant="ghost" size="lg" className="text-white hover:bg-white/10">Browse properties</Button>
                </>
              )}
            </div>
            <p className="mt-4 text-[11px] text-brand-100/80">No credit card required · Free for customers and buyers</p>
          </div>
        </div>
      </section>
    </div>
  );
}
