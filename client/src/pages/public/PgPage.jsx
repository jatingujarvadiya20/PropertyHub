import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search, SlidersHorizontal, Sparkles, Map as MapIcon, LayoutGrid, X, GraduationCap,
  BriefcaseBusiness, UserRound, Radio, ShieldCheck, ArrowRight, MapPin,
} from 'lucide-react';
import api from '../../lib/api';
import { PgListingCard, PgListingSkeleton } from '../../components/property/PgListingCard';
import { MapEmbed } from '../../components/property/MapEmbed';
import { Modal } from '../../components/ui/Modal';
import {
  Alert, Badge, Button, Checkbox, EmptyState, Input, Pagination, Select,
} from '../../components/ui/Primitives';
import { cn } from '../../lib/utils';
import {
  CITY_CENTERS, FURNISHING_OPTIONS, INDIA_CITIES, NEARBY_RADIUS_KM, nearestCity,
  PG_AUDIENCES, PG_FOOD, PG_GENDERS, PG_ROOM_TYPES, STATES_AND_UTS,
} from '../../lib/constants';

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Rent: low to high' },
  { value: 'price_desc', label: 'Rent: high to low' },
  { value: 'rating', label: 'Top rated' },
  { value: 'popular', label: 'Most viewed' },
];

const DEFAULT_FILTERS = {
  q: '', state: '', city: '', roomType: '', genderPolicy: '', food: '',
  idealFor: '', furnishing: '', minRent: '', maxRent: '', sort: 'newest', page: 1,
};

const FALLBACK_OPTIONS = {
  states: STATES_AND_UTS.map((name) => ({ name })),
  cities: INDIA_CITIES.map(([city, state, lat, lng]) => ({ city, state, lat, lng })),
  roomTypes: PG_ROOM_TYPES,
  genderPolicies: PG_GENDERS,
  foodOptions: PG_FOOD,
  audiences: PG_AUDIENCES,
  furnishings: FURNISHING_OPTIONS,
  source: {
    provider: 'local', enabled: false,
    label: 'Demo PG listings (PropertyHub catalog)',
    note: 'Demo listings across India. Enable PG_LIVE_PROVIDER for real place results.',
  },
  aiEnabled: false,
};

function filtersFromParams(params) {
  const next = { ...DEFAULT_FILTERS };
  for (const key of Object.keys(DEFAULT_FILTERS)) {
    const value = params.get(key);
    if (value) next[key] = key === 'page' ? Math.max(1, Number(value) || 1) : value;
  }
  return next;
}

function toParams(filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === '' || value === undefined || value === null) return;
    if (key === 'page' && Number(value) === 1) return;
    if (key === 'sort' && value === 'newest') return;
    params.set(key, String(value));
  });
  return params;
}

function PgFilterForm({ draft, setDraft, onApply, onReset, options, resultCount, compact }) {
  const cities = useMemo(
    () => options.cities.filter((c) => !draft.state || c.state === draft.state),
    [options.cities, draft.state]
  );
  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value, ...(key === 'state' ? { city: '' } : {}), page: 1 }));
  const selectedAudiences = String(draft.idealFor || '').split(',').filter(Boolean);

  const toggleAudience = (value) => {
    const list = selectedAudiences.includes(value)
      ? selectedAudiences.filter((a) => a !== value)
      : [...selectedAudiences, value];
    set('idealFor', list.join(','));
  };

  return (
    <div className={cn('space-y-4', compact ? '' : 'rounded-2xl border border-navy-100 bg-white p-4 shadow-soft')}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-navy-900">Filters</p>
          <p className="text-[11px] text-navy-500">{resultCount || 0} matching PG listing{resultCount === 1 ? '' : 's'}</p>
        </div>
        <button type="button" onClick={onReset} className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">Reset</button>
      </div>

      <Input
        label="Keyword"
        placeholder="Area, college, office…"
        icon={Search}
        value={draft.q}
        onChange={(e) => set('q', e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') onApply(draft); }}
      />
      <div className="grid gap-3">
        <Select
          label="State / UT"
          placeholder="Anywhere in India"
          options={options.states.map((s) => ({ value: s.name, label: s.name }))}
          value={draft.state}
          onChange={(e) => set('state', e.target.value)}
        />
        <Select
          label="City"
          placeholder="Any city"
          options={cities.map((c) => ({ value: c.city, label: c.city }))}
          value={draft.city}
          onChange={(e) => set('city', e.target.value)}
        />
        <Select label="Room type" placeholder="Any room type" options={options.roomTypes} value={draft.roomType} onChange={(e) => set('roomType', e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="For" placeholder="Anyone" options={options.genderPolicies} value={draft.genderPolicy} onChange={(e) => set('genderPolicy', e.target.value)} />
          <Select label="Food" placeholder="Any" options={options.foodOptions} value={draft.food} onChange={(e) => set('food', e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Min rent (₹)" type="number" min="0" placeholder="5000" value={draft.minRent} onChange={(e) => set('minRent', e.target.value)} />
          <Input label="Max rent (₹)" type="number" min="0" placeholder="25000" value={draft.maxRent} onChange={(e) => set('maxRent', e.target.value)} />
        </div>
        <Select label="Furnishing" placeholder="Any furnishing" options={options.furnishings} value={draft.furnishing} onChange={(e) => set('furnishing', e.target.value)} />
      </div>

      <div>
        <p className="label-base">Ideal for</p>
        <div className="space-y-2">
          {options.audiences.map((a) => (
            <Checkbox
              key={a.value}
              label={a.label}
              checked={selectedAudiences.includes(a.value)}
              onChange={() => toggleAudience(a.value)}
            />
          ))}
        </div>
      </div>

      <Button fullWidth icon={Search} onClick={() => onApply(draft)}>Show PGs</Button>
    </div>
  );
}

export default function PgPage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const [draft, setDraft] = useState(filters);
  const [options, setOptions] = useState(FALLBACK_OPTIONS);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('grid');
  const [mobileFilters, setMobileFilters] = useState(false);
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [nearby, setNearby] = useState(null);

  useEffect(() => { setDraft(filters); }, [filters]);

  useEffect(() => {
    let active = true;
    api.get('/pg/filters')
      .then((res) => { if (active) setOptions({ ...FALLBACK_OPTIONS, ...res.data.data }); })
      .catch(() => { /* keep built-in nationwide fallback */ });
    return () => { active = false; };
  }, []);

  const queryString = useMemo(() => {
    const params = toParams(filters);
    if (nearby) {
      params.set('lat', String(nearby.lat));
      params.set('lng', String(nearby.lng));
      params.set('radius', String(NEARBY_RADIUS_KM));
    }
    return params.toString();
  }, [filters, nearby]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get(`/pg?${queryString}`)
      .then((res) => { if (active) setData(res.data.data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [queryString]);

  const applyFilters = useCallback((next, page = 1, clearLocation = true) => {
    setAiResult(null);
    setAiError('');
    if (clearLocation) setNearby(null);
    setParams(toParams({ ...filters, ...next, page }));
    setMobileFilters(false);
  }, [filters, setParams]);

  const reset = useCallback(() => {
    setAiResult(null);
    setAiError('');
    setAiQuery('');
    setNearby(null);
    setParams(new URLSearchParams());
    setMobileFilters(false);
  }, [setParams]);

  const applyDetectedLocation = useCallback((location) => {
    setNearby(location);
    if (location && (filters.city || filters.state)) {
      setParams(toParams({ ...filters, city: '', state: '', page: 1 }));
    }
  }, [filters, setParams]);

  const runAiSearch = async () => {
    const query = aiQuery.trim() || filters.q.trim();
    if (query.length < 3) {
      setAiError('Describe the PG you need, e.g. “girls PG for students in Pune under 12k”.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const paramsForSearch = toParams(filters);
      paramsForSearch.delete('q');
      paramsForSearch.delete('page');
      const res = await api.post('/pg/ai-search', { query }, { params: paramsForSearch });
      setAiResult(res.data.data);
      setDraft((d) => ({ ...d, q: query }));
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const listings = aiResult ? aiResult.listings : data?.listings || [];
  const total = aiResult ? aiResult.count : (data?.meta?.total ?? data?.catalogueCount ?? data?.count ?? 0);
  const provider = options.source || FALLBACK_OPTIONS.source;
  const interpretation = aiResult?.interpretation;
  const center = CITY_CENTERS[filters.city] || CITY_CENTERS[indiaCityFrom(filters.city)] || [22.9734, 78.6569];
  const nearbyCity = nearby ? nearestCity(nearby.lat, nearby.lng) : null;
  const activeChips = Object.entries(filters)
    .filter(([key, value]) => !['page', 'sort', 'q'].includes(key) && value !== '' && value !== DEFAULT_FILTERS[key])
    .map(([key, value]) => ({ key, value }));

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden bg-navy-950 py-12 text-white sm:py-16">
        <div className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="container-page relative">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-300">PG & Co-living across India</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Find a room that feels like <span className="text-brand-300">home</span>.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-navy-300 sm:text-base">
              Verified-style PG listings for students, workers and employees in every Indian state and union territory.
              Describe what you need and let Gemini match rooms, budgets and neighbourhoods.
            </p>
          </div>

          <div className="mt-7 flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/10 p-2 backdrop-blur sm:flex-row">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-white px-4 py-3 text-navy-900">
              <Search className="h-4 w-4 shrink-0 text-navy-400" />
              <input
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') runAiSearch(); }}
                placeholder="Try: girls PG for students in Kochi under ₹10k with food"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-navy-400"
                aria-label="Describe your ideal PG"
              />
            </div>
            <Button variant="primary" icon={Sparkles} loading={aiLoading} onClick={runAiSearch} className="shrink-0">
              Find with Gemini
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { icon: GraduationCap, label: 'Student PGs', value: 'student' },
              { icon: BriefcaseBusiness, label: 'For professionals', value: 'worker' },
              { icon: UserRound, label: 'Employee rooms', value: 'employee' },
            ].map(({ icon: Icon, label, value }) => (
              <button
                key={value}
                type="button"
                onClick={() => applyFilters({ idealFor: value })}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-navy-200 transition hover:border-brand-300/50 hover:bg-white/10 hover:text-white"
              >
                <Icon className="h-3.5 w-3.5 text-brand-300" /> {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="container-page py-8 sm:py-10">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-navy-900">
              {loading ? 'Searching PGs…' : `${total} PG listing${total === 1 ? '' : 's'}${filters.city ? ` in ${filters.city}` : filters.state ? ` in ${filters.state}` : ' across India'}`}
            </h2>
            <p className="mt-1 text-xs text-navy-500">
              Showing {listings.length} per page · {options.cities.length} cities · {options.states.length} states & union territories · {provider.label}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-navy-200 bg-white p-1">
              <button type="button" onClick={() => setView('grid')} className={cn('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold', view === 'grid' ? 'bg-navy-900 text-white' : 'text-navy-500 hover:text-navy-800')}>
                <LayoutGrid className="h-3.5 w-3.5" /> Grid
              </button>
              <button type="button" onClick={() => setView('map')} className={cn('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold', view === 'map' ? 'bg-navy-900 text-white' : 'text-navy-500 hover:text-navy-800')}>
                <MapIcon className="h-3.5 w-3.5" /> Map
              </button>
            </div>
            <Select containerClassName="w-40" value={filters.sort} onChange={(e) => applyFilters({ sort: e.target.value })} options={SORTS} />
            <Button variant="outline" icon={SlidersHorizontal} className="lg:hidden" onClick={() => setMobileFilters(true)}>
              Filters {activeChips.length > 0 && <span className="ml-1 rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{activeChips.length}</span>}
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-3">
              <PgFilterForm draft={draft} setDraft={setDraft} onApply={applyFilters} onReset={reset} options={options} resultCount={total} />
              <div className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  <p className="text-xs font-bold text-navy-900">AI PG match</p>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-navy-600">
                  Gemini reads your full sentence — budget, gender, food, room sharing and city — then explains the matches.
                </p>
                <Button size="sm" variant="soft" className="mt-2" fullWidth onClick={runAiSearch} loading={aiLoading} icon={Sparkles}>Find my PG</Button>
                {aiError && <p className="mt-2 text-[11px] font-medium text-rose-600">{aiError}</p>}
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            {activeChips.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-navy-400">Active</span>
                {activeChips.map(({ key, value }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyFilters({ [key]: '' })}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold capitalize text-brand-700 ring-1 ring-inset ring-brand-100 hover:bg-brand-100"
                  >
                    {key === 'idealFor' ? 'for' : key === 'genderPolicy' ? 'for' : key.replace(/([A-Z])/g, ' $1')}: {value} <X className="h-3 w-3" />
                  </button>
                ))}
                <button type="button" onClick={reset} className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">Clear all</button>
              </div>
            )}

            {aiError && <Alert tone="warning" className="mb-4">{aiError}</Alert>}
            {error && <Alert tone="error" className="mb-4">{error}</Alert>}

            {interpretation && (
              <Alert tone="info" icon={Sparkles} className="mb-4" title="Gemini PG interpretation">
                <p>{interpretation.insight}</p>
                {interpretation.relaxed?.length > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-amber-800">
                    Relaxed to show alternatives: {interpretation.relaxed.join(', ').replace(/_/g, ' ')}.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone={String(interpretation.provider || '').includes('gemini') ? 'emerald' : 'slate'} size="sm">
                    {String(interpretation.provider || '').includes('gemini') ? 'Interpreted by Gemini' : 'Local interpretation fallback'}
                  </Badge>
                  {Object.entries(interpretation.filters || {})
                    .filter(([key, value]) => key !== 'provider' && value && (!Array.isArray(value) || value.length))
                    .map(([key, value]) => (
                      <Badge key={key} tone="blue" size="sm">{key}: {Array.isArray(value) ? value.join(', ') : String(value)}</Badge>
                    ))}
                  <button type="button" onClick={() => setAiResult(null)} className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-700 underline">Show filtered results <X className="h-3 w-3" /></button>
                </div>
              </Alert>
            )}

            {nearby && view === 'map' && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-100 bg-brand-50/70 px-3 py-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-700">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Near {nearbyCity?.city || 'my location'} · within {NEARBY_RADIUS_KM} km
                </span>
                <button type="button" onClick={() => setNearby(null)} className="text-[11px] font-semibold text-brand-700 underline">
                  Show all PGs
                </button>
              </div>
            )}
            {view === 'map' ? (
              <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
                <MapEmbed
                  lat={center[0]}
                  lng={center[1]}
                  label={filters.city || 'India'}
                  height={520}
                  className="h-64 sm:h-[520px] xl:h-full"
                  autoLocate
                  onLocationChange={applyDetectedLocation}
                />
                <div className="max-h-[320px] space-y-3 overflow-y-auto pr-1 sm:max-h-[520px]">
                  {loading
                    ? Array.from({ length: 4 }).map((_, i) => <PgListingSkeleton key={i} />)
                    : listings.length === 0
                      ? (
                        <div className="rounded-xl border border-navy-100 bg-white p-4 text-xs text-navy-500">
                          No PG listings within {NEARBY_RADIUS_KM} km of your location.
                          <button type="button" onClick={() => setNearby(null)} className="ml-1 font-semibold text-brand-700 underline">Show all</button>
                        </div>
                      )
                      : listings.map((p) => <PgListingCard key={p._id || p.id} listing={p} compact />)}
                </div>
              </div>
            ) : loading ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => <PgListingSkeleton key={i} />)}
              </div>
            ) : listings.length === 0 ? (
              <div className="rounded-2xl border border-navy-100 bg-white shadow-soft">
                <EmptyState
                  icon={MapPin}
                  title="No PGs matched those filters"
                  description="Try another city, increase the budget, or describe your requirements to Gemini."
                  action={<Button onClick={reset} variant="outline">Reset filters</Button>}
                />
              </div>
            ) : (
              <>
                {data?.live?.count > 0 && !aiResult && (
                  <Alert tone="info" icon={Radio} className="mb-4" title={`${data.live.count} live result${data.live.count === 1 ? '' : 's'} included`}>
                    {data.live.label}. {data.live.note}
                  </Alert>
                )}
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {listings.map((p) => <PgListingCard key={p._id || p.id || p.url} listing={p} />)}
                </div>
                {!aiResult && data?.meta?.pages > 1 && (
                  <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onChange={(page) => applyFilters({}, page, false)} className="mt-6 rounded-2xl border border-navy-100 bg-white" />
                )}
              </>
            )}

            {!aiResult && !loading && (
              <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-2xl border border-navy-100 bg-white p-5 shadow-soft sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-navy-900">Can't find the right room?</p>
                  <p className="mt-0.5 text-xs text-navy-500">Post your requirement and PropertyHub will help you shortlist matching PGs.</p>
                </div>
                <Button to="/contact" variant="outline" size="sm" icon={ArrowRight}>Contact us</Button>
              </div>
            )}
          </div>
        </div>

        <Modal open={mobileFilters} onClose={() => setMobileFilters(false)} title="Filter PG listings" size="sm">
          <PgFilterForm draft={draft} setDraft={setDraft} onApply={applyFilters} onReset={reset} options={options} resultCount={total} compact />
        </Modal>
      </div>
    </div>
  );
}

function indiaCityFrom(city = '') {
  const match = INDIA_CITIES.find(([name]) => name.toLowerCase() === city.toLowerCase());
  return match ? match[0] : '';
}
