import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Map as MapIcon, LayoutGrid, Sparkles, X, MapPin, ChevronDown } from 'lucide-react';
import api from '../../lib/api';
import { PropertyCard, PropertyCardSkeleton } from '../../components/property/PropertyCard';
import { PropertyFilters, EMPTY_FILTERS, ActiveFilterPills } from '../../components/property/PropertyFilters';
import { MapEmbed } from '../../components/property/MapEmbed';
import { Button, EmptyState, Pagination, Select, Badge, Alert } from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { cn, formatINR } from '../../lib/utils';
import { CITY_CENTERS, CATEGORY_TABS, NEARBY_RADIUS_KM, nearestCity } from '../../lib/constants';

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'popular', label: 'Most viewed' },
  { value: 'rating', label: 'Top rated' },
  { value: 'area_desc', label: 'Largest area' },
];

export default function PropertiesPage() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({ ...EMPTY_FILTERS, ...Object.fromEntries(params.entries()) }));
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [nearby, setNearby] = useState(null);

  const page = Number(params.get('page') || 1);

  const queryFromFilters = useCallback((f, p = 1) => {
    const q = {};
    Object.entries(f).forEach(([k, v]) => {
      if (k === 'amenities' && Array.isArray(v) && v.length) q.amenities = v.join(',');
      else if (v !== '' && v !== undefined && v !== null && k !== 'page') q[k] = v;
    });
    if (p > 1) q.page = p;
    return q;
  }, []);

  const fetchProperties = useCallback(async (f, p, location) => {
    setLoading(true);
    setError('');
    try {
      const params = queryFromFilters(f, p);
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
        params.radius = NEARBY_RADIUS_KM;
      }
      const res = await api.get('/properties', { params });
      setData(res.data.data);
      setMeta(res.data.meta || { page: p, pages: 1, total: res.data.data.length });
    } catch (err) {
      setError(err.message);
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [queryFromFilters]);

  useEffect(() => {
    const next = { ...EMPTY_FILTERS, ...Object.fromEntries(params.entries()) };
    if (next.amenities && typeof next.amenities === 'string') next.amenities = next.amenities.split(',').filter(Boolean);
    setFilters(next);
    fetchProperties(next, Number(params.get('page') || 1), nearby);
    setAiResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString(), nearby, fetchProperties]);

  const applyFilters = (next, pageNum = 1, clearLocation = true) => {
    if (clearLocation) setNearby(null);
    const q = queryFromFilters(next, pageNum);
    setParams(q);
  };

  const applyCategory = (category) => {
    const next = { ...filters, category };
    if (category !== 'pg' && filters.type === 'pg') next.type = '';
    applyFilters(next);
  };

  const reset = () => {
    setNearby(null);
    setParams({});
    setAiResult(null);
  };

  const applyDetectedLocation = useCallback((location) => {
    setNearby(location);
    if (location && (filters.city || filters.state)) {
      setParams(queryFromFilters({ ...filters, city: '', state: '' }, 1));
    }
  }, [filters, queryFromFilters, setParams]);

  const removeFilter = (key) => {
    setNearby(null);
    const next = { ...filters };
    next[key] = key === 'amenities' ? [] : key === 'sort' ? 'newest' : '';
    if (key === 'category' && filters.type === 'pg') next.type = '';
    applyFilters(next);
  };

  const runAiSearch = async () => {
    if (!filters.q?.trim()) {
      setAiError('Type what you are looking for first, e.g. “3 BHK villa in Pune under 80k”.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.post('/ai/search', { query: filters.q });
      setAiResult(res.data.data);
      setFiltersOpen(false);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const cityCenter = CITY_CENTERS[filters.city] || CITY_CENTERS.Mumbai;
  const nearbyCity = nearby ? nearestCity(nearby.lat, nearby.lng) : null;
  const shown = aiResult ? aiResult.properties : data;
  const total = aiResult ? aiResult.count : meta.total;

  const chips = useMemo(() => Object.entries(filters).filter(([k, v]) => k !== 'sort' && k !== 'page' && v !== '' && !(Array.isArray(v) && !v.length)), [filters]);

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-600">Property marketplace</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-navy-900">
            {filters.category === 'rent' ? 'Homes for rent' : filters.category === 'pg' ? 'PG rooms & co-living' : filters.category === 'sale' ? 'Properties for sale' : filters.category === 'commercial' ? 'Commercial spaces' : 'Explore every property'}
          </h1>
          <p className="mt-1 text-sm text-navy-500">
            {loading ? 'Finding the best matches…' : `${total} verified listing${total === 1 ? '' : 's'}${filters.city ? ` in ${filters.city}` : ' across India'}`}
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
          <Button variant="soft" size="sm" icon={SlidersHorizontal} onClick={() => setFiltersOpen(true)} className="border border-brand-100">
            Filters {chips.length > 0 && <span className="ml-0.5 rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{chips.length}</span>}
          </Button>
          <div className="no-scrollbar flex w-full gap-1 overflow-x-auto rounded-xl border border-navy-100 bg-white p-1 lg:w-auto" aria-label="Looking to">
            {CATEGORY_TABS.map((c) => (
              <button
                key={c.value || 'all'}
                type="button"
                onClick={() => applyCategory(c.value)}
                className={cn(
                  'shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  (filters.category || '') === c.value ? 'bg-navy-900 text-white' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-800'
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
          <Select
            containerClassName="w-44"
            value={filters.sort || 'newest'}
            onChange={(e) => applyFilters({ ...filters, sort: e.target.value })}
            options={SORTS}
          />
        </div>
      </div>

      <div>
          {chips.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-navy-400">Active</span>
              <ActiveFilterPills filters={filters} onRemove={removeFilter} />
              <button type="button" onClick={reset} className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">Clear all</button>
            </div>
          )}

          {aiResult && (
            <Alert tone="info" className="mb-4" icon={Sparkles} title="AI interpretation">
              <p>{aiResult.interpretation}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(aiResult.filters || {}).filter(([k, v]) => v && !['provider'].includes(k)).map(([k, v]) => (
                  <Badge key={k} tone="blue" size="sm">{k}: {Array.isArray(v) ? v.join(', ') : String(v)}</Badge>
                ))}
                <button type="button" onClick={() => setAiResult(null)} className="ml-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-700 underline">Show standard results <X className="h-3 w-3" /></button>
              </div>
            </Alert>
          )}
          {aiError && <Alert tone="warning" className="mb-4">{aiError}</Alert>}
          {error && <Alert tone="error" className="mb-4">{error}</Alert>}

          {nearby && view === 'map' && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-100 bg-brand-50/70 px-3 py-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-700">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Near {nearbyCity?.city || 'my location'} · within {NEARBY_RADIUS_KM} km
              </span>
              <button type="button" onClick={() => setNearby(null)} className="text-[11px] font-semibold text-brand-700 underline">
                Show all properties
              </button>
            </div>
          )}
          {view === 'map' ? (
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <MapEmbed
                lat={cityCenter[0]}
                lng={cityCenter[1]}
                label={filters.city || 'India'}
                height={520}
                className="h-64 sm:h-[520px] xl:h-full"
                autoLocate
                onLocationChange={applyDetectedLocation}
              />
              <div className="max-h-[320px] space-y-3 overflow-y-auto pr-1 sm:max-h-[520px]">
                {loading
                  ? Array.from({ length: 4 }).map((_, i) => <PropertyCardSkeleton key={i} />)
                  : shown.length === 0
                    ? (
                      <div className="rounded-xl border border-navy-100 bg-white p-4 text-xs text-navy-500">
                        No properties within {NEARBY_RADIUS_KM} km of your location.
                        <button type="button" onClick={() => setNearby(null)} className="ml-1 font-semibold text-brand-700 underline">Show all</button>
                      </div>
                    )
                    : shown.map((p) => <PropertyCard key={p._id} property={p} compact />)}
              </div>
            </div>
          ) : loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => <PropertyCardSkeleton key={i} />)}
            </div>
          ) : shown.length === 0 ? (
            <div className="rounded-2xl border border-navy-100 bg-white shadow-soft">
              <EmptyState
                icon={Search}
                title="No properties match those filters"
                description="Try widening your budget, removing a filter, or exploring a nearby city."
                action={<Button onClick={reset} variant="outline">Reset filters</Button>}
              />
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((p) => <PropertyCard key={p._id} property={p} />)}
              </div>
              {!aiResult && meta.pages > 1 && (
                <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={(p) => applyFilters(filters, p, false)} className="mt-6 rounded-2xl border border-navy-100 bg-white" />
              )}
            </>
          )}
      </div>

      <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" size="lg">
        <PropertyFilters
          value={filters}
          onApply={(f) => { applyFilters(f); setFiltersOpen(false); }}
          onReset={() => { reset(); setFiltersOpen(false); }}
          resultCount={total}
          loading={loading}
        />
        <div className="mt-4 rounded-2xl border border-navy-100 bg-navy-50/40 p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><Sparkles className="h-4 w-4" /></span>
            <p className="text-xs font-bold text-navy-900">Smart search</p>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-navy-500">Describe your ideal home in plain English and let AI interpret the filters.</p>
          <Button size="sm" variant="soft" className="mt-2" onClick={runAiSearch} loading={aiLoading} icon={Sparkles}>Interpret my search</Button>
          {aiError && <p className="mt-2 text-[11px] text-rose-600">{aiError}</p>}
        </div>
      </Modal>
    </div>
  );
}
