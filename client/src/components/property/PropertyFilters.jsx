import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X, RotateCcw, MapPin } from 'lucide-react';
import { Button, Input, Select, Badge, Checkbox } from '../ui/Primitives';
import { CITIES, PROPERTY_TYPES, CATEGORY_TABS, FURNISHING_OPTIONS, AMENITIES } from '../../lib/constants';
import { cn } from '../../lib/utils';

export const EMPTY_FILTERS = {
  q: '',
  city: '',
  category: '',
  type: '',
  minPrice: '',
  maxPrice: '',
  bedrooms: '',
  bathrooms: '',
  furnishing: '',
  amenities: [],
  sort: 'newest',
  availability: '',
};

export function PropertyFilters({ value, onChange, onApply, onReset, resultCount, loading, variant = 'panel' }) {
  const [draft, setDraft] = useState(value || EMPTY_FILTERS);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setDraft(value || EMPTY_FILTERS);
  }, [value]);

  const set = (key, val) => setDraft((d) => {
    const next = { ...d, [key]: val };
    if (key === 'category' && d.type === 'pg' && val !== 'pg') next.type = '';
    return next;
  });

  const apply = () => {
    const clean = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== '' && !(Array.isArray(v) && v.length === 0)));
    onApply?.(clean);
    setOpen(false);
  };

  const reset = () => {
    setDraft(EMPTY_FILTERS);
    onReset?.();
    setOpen(false);
  };

  const toggleAmenity = (amenity) => {
    setDraft((d) => ({
      ...d,
      amenities: d.amenities.includes(amenity) ? d.amenities.filter((a) => a !== amenity) : [...d.amenities, amenity],
    }));
  };

  const activeCount = Object.entries(draft).filter(([k, v]) => k !== 'sort' && v !== '' && !(Array.isArray(v) && !v.length)).length;

  const body = (
    <div className="space-y-5">
      <div>
        <label className="label-base">Keyword</label>
        <Input
          placeholder="Search by title, area, city or ID"
          icon={Search}
          value={draft.q}
          onChange={(e) => set('q', e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && apply()}
        />
      </div>

      <div>
        <label className="label-base">Looking to</label>
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-navy-50 p-1">
          {CATEGORY_TABS.map((c) => (
            <button
              key={c.value || 'all'}
              type="button"
              onClick={() => set('category', c.value)}
              className={cn(
                'rounded-lg px-3 py-2 text-xs font-semibold transition',
                (draft.category || '') === c.value ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-500 hover:text-navy-800'
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="City" placeholder="Any city" options={CITIES.map((c) => ({ value: c, label: c }))} value={draft.city} onChange={(e) => set('city', e.target.value)} />
        <Select label="Property type" placeholder="Any type" options={PROPERTY_TYPES} value={draft.type} onChange={(e) => set('type', e.target.value)} />
      </div>

      <div>
        <label className="label-base">Price range (₹)</label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input type="number" placeholder="Min" value={draft.minPrice} onChange={(e) => set('minPrice', e.target.value)} />
          <Input type="number" placeholder="Max" value={draft.maxPrice} onChange={(e) => set('maxPrice', e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label="Bedrooms"
          placeholder="Any"
          options={[{ value: '1', label: '1+' }, { value: '2', label: '2+' }, { value: '3', label: '3+' }, { value: '4', label: '4+' }, { value: '5', label: '5+' }]}
          value={draft.bedrooms}
          onChange={(e) => set('bedrooms', e.target.value)}
        />
        <Select label="Furnishing" placeholder="Any" options={FURNISHING_OPTIONS} value={draft.furnishing} onChange={(e) => set('furnishing', e.target.value)} />
      </div>

      <div>
        <label className="label-base">Amenities</label>
        <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto pr-1">
          {AMENITIES.slice(0, 16).map((a) => (
            <Checkbox key={a} label={a} checked={draft.amenities.includes(a)} onChange={() => toggleAmenity(a)} />
          ))}
        </div>
      </div>

      <div className="flex gap-2 border-t border-navy-100 pt-4">
        <Button fullWidth onClick={apply} loading={loading}>Show results</Button>
        <Button variant="outline" onClick={reset} icon={RotateCcw}>Reset</Button>
      </div>
    </div>
  );

  if (variant === 'bar') {
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-3 shadow-soft">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              className="input-base pl-9"
              placeholder="Search city, area or property"
              value={draft.q}
              onChange={(e) => set('q', e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && apply()}
            />
          </div>
          <Select containerClassName="w-full sm:w-36" value={draft.city} onChange={(e) => set('city', e.target.value)} options={CITIES.map((c) => ({ value: c, label: c }))} placeholder="City" />
          <Select containerClassName="w-full sm:w-40" value={draft.category} onChange={(e) => set('category', e.target.value)} options={CATEGORY_TABS.slice(1)} placeholder="Buy, rent or PG" />
          <Button variant="outline" icon={SlidersHorizontal} onClick={() => setOpen((o) => !o)}>
            Filters {activeCount > 0 && <span className="ml-1 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] text-white">{activeCount}</span>}
          </Button>
          <Button onClick={apply} loading={loading}>Search</Button>
        </div>
        {open && <div className="mt-4 border-t border-navy-100 pt-4">{body}</div>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-display text-sm font-bold text-navy-900">
          <SlidersHorizontal className="h-4 w-4 text-brand-600" /> Refine search
        </h3>
        {resultCount !== undefined && <Badge tone="slate">{resultCount} results</Badge>}
      </div>
      {body}
    </div>
  );
}

export function ActiveFilterPills({ filters, onRemove, className }) {
  const entries = Object.entries(filters || {}).filter(([k, v]) => k !== 'sort' && v !== '' && v !== undefined && !(Array.isArray(v) && !v.length));
  if (!entries.length) return null;
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {entries.map(([k, v]) => (
        <button
          key={k}
          type="button"
          onClick={() => onRemove?.(k)}
          className="inline-flex items-center gap-1 rounded-full border border-navy-200 bg-white px-2.5 py-1 text-[11px] font-medium capitalize text-navy-600 transition hover:border-rose-200 hover:text-rose-600"
        >
          {k === 'q' ? 'Search' : k}: {Array.isArray(v) ? v.join(', ') : String(v).replace(/_/g, ' ')}
          <X className="h-3 w-3" />
        </button>
      ))}
    </div>
  );
}

export function LocationHint({ city }) {
  if (!city) return null;
  return (
    <p className="flex items-center gap-1 text-xs text-navy-500">
      <MapPin className="h-3.5 w-3.5" /> Popular in {city}
    </p>
  );
}
