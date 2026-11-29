import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe2, Search, ShieldAlert, Sparkles, ExternalLink, ArrowUpRight, RefreshCw, Power } from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Card, CardHeader, Input, Select, Alert, Badge, EmptyState,
} from '../../components/ui/Primitives';
import { CATEGORIES, INDIA_CITIES, PROPERTY_TYPES, STATES_AND_UTS } from '../../lib/constants';
import { titleCase, cn } from '../../lib/utils';

export default function GoogleImportPage() {
  const toast = useToast();
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [form, setForm] = useState({
    query: '2 BHK apartment near Prahlad Nagar',
    city: 'Ahmedabad',
    state: 'Gujarat',
    type: 'apartment',
    category: 'rent',
    limit: 8,
    publish: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const loadStatus = async () => {
    setStatusLoading(true);
    try {
      const res = await api.get('/properties/google/status');
      setStatus(res.data.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setStatusLoading(false);
    }
  };

  const toggleImporter = async () => {
    if (!status || toggleLoading) return;
    const enabled = !status.enabled;
    setToggleLoading(true);
    try {
      const res = await api.patch('/properties/google/toggle', { enabled });
      setStatus(res.data.data);
      window.dispatchEvent(new CustomEvent('propertyhub:maps-key-changed', {
        detail: { enabled: res.data.data.configured },
      }));
      toast.success(res.data.message);
      if (enabled && !res.data.data.configured) {
        toast.warning('Switch is On, but the Maps key is not available. No imports can run yet.');
      }
    } catch (err) {
      const message = err?.message || 'Could not change the importer switch';
      setError(message);
      toast.error(message);
    } finally {
      setToggleLoading(false);
    }
  };

  useEffect(() => { loadStatus(); }, []);

  const cityOptions = useMemo(() => {
    const list = form.state ? INDIA_CITIES.filter(([, state]) => state === form.state) : INDIA_CITIES;
    return list.map(([city]) => ({ value: city, label: city }));
  }, [form.state]);

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.query.trim().length < 3) {
      setError('Describe the property or area to search.');
      return;
    }
    if (!available) {
      setError(status?.configured ? 'Google importer is switched Off. Turn it On first.' : 'Google Maps key is Off. Turn the switch On first.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await api.post('/properties/google/import', {
        ...form,
        query: form.query.trim(),
        limit: Number(form.limit),
      });
      setResult(res.data.data);
      toast.success(res.data.message);
    } catch (err) {
      const message = err?.message || 'Google import failed';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const available = Boolean(status?.available);

  return (
    <div>
      <PageHeader
        title="Import real listings from Google"
        description="Search Google Places and save real properties with their map location and photos. Every imported listing is clearly labelled."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadStatus} loading={statusLoading}>Check connection</Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-navy-100 bg-white p-4 shadow-card">
        <div className="flex items-start gap-3">
          <span className={cn('rounded-xl p-2', available ? 'bg-emerald-50 text-emerald-600' : 'bg-navy-50 text-navy-500')}>
            <Power className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-navy-900">Google importer switch</p>
            <p className="mt-0.5 text-xs leading-relaxed text-navy-500">
              {available
                ? 'On — Maps key is enabled and Google searches are allowed.'
                : status?.configured
                  ? 'Key is enabled, but the importer switch is Off.'
                  : 'Off — Maps key is disabled. Turn the switch On to enable it.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={status?.enabled ? 'emerald' : 'slate'} size="sm">{status?.enabled ? 'ON' : 'OFF'}</Badge>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(status?.enabled)}
            aria-label={status?.enabled ? 'Turn Google importer off' : 'Turn Google importer on'}
            onClick={toggleImporter}
            disabled={statusLoading || toggleLoading}
            className={cn(
              'relative h-7 w-12 shrink-0 rounded-full transition focus:outline-none focus:ring-2 focus:ring-brand-300 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60',
              status?.enabled ? 'bg-emerald-500' : 'bg-navy-300'
            )}
          >
            <span className={cn('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', status?.enabled ? 'left-6' : 'left-1')} />
          </button>
        </div>
      </div>

      <Alert tone={available ? 'success' : 'warning'} icon={available ? Globe2 : ShieldAlert} title={status?.label || (statusLoading ? 'Checking Google connection…' : 'Google Places is not configured')} className="mb-5">
        {status?.note || 'Turn the switch On to enable the Maps key and this importer.'}
      </Alert>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader title="Search & import" subtitle="One search can import up to 20 places. Duplicate places are skipped automatically." icon={Search} />
          <form onSubmit={submit} className="space-y-4 p-5">
            {error && <Alert tone="error">{error}</Alert>}
            <Input
              label="Google search query"
              placeholder="e.g. 3 BHK villa in Vesu Surat"
              value={form.query}
              onChange={(e) => update('query', e.target.value)}
              icon={Search}
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="State / UT"
                value={form.state}
                onChange={(e) => { update('state', e.target.value); update('city', ''); }}
                options={STATES_AND_UTS.map((s) => ({ value: s, label: s }))}
                placeholder="Anywhere in India"
              />
              <Select
                label="City"
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
                options={cityOptions}
                placeholder="Any city"
              />
              <Select
                label="Property type"
                value={form.type}
                onChange={(e) => update('type', e.target.value)}
                options={PROPERTY_TYPES}
              />
              <Select
                label="Listing category"
                value={form.category}
                onChange={(e) => update('category', e.target.value)}
                options={CATEGORIES}
              />
              <Input
                label="Maximum results"
                type="number"
                min="1"
                max="20"
                value={form.limit}
                onChange={(e) => update('limit', e.target.value)}
              />
              <div className="flex items-end">
                <label className="flex cursor-pointer items-center gap-2.5 pb-2 text-sm text-navy-700">
                  <input
                    type="checkbox"
                    checked={form.publish}
                    onChange={(e) => update('publish', e.target.checked)}
                    className="h-4 w-4 rounded border-navy-300 accent-brand-600"
                  />
                  Publish immediately
                </label>
              </div>
            </div>
            <Button type="submit" icon={Sparkles} loading={busy} disabled={!available} className="w-full sm:w-auto">
              Search Google & import
            </Button>
            <p className="text-[11px] leading-relaxed text-navy-500">
              Google Places provides real names, addresses, coordinates and photos. It does not provide verified rent, bedrooms or availability, so imported listings show “Price on request” and a provenance label.
            </p>
          </form>
        </Card>

        <Card>
          <CardHeader title="Import result" subtitle="Newly saved listings appear in the marketplace right away." icon={Globe2} />
          <div className="p-5">
            {!result && !busy && (
              <EmptyState
                icon={Globe2}
                title="No import yet"
                description="Run a search to see how many Google places were saved, skipped or unavailable."
              />
            )}
            {busy && <p className="py-10 text-center text-sm text-navy-500">Searching Google Places and saving listings…</p>}
            {result && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="brand">Searched {result.searched}</Badge>
                  <Badge tone="emerald">Saved {result.created?.length || 0}</Badge>
                  <Badge tone="slate">Skipped {result.skipped?.length || 0}</Badge>
                </div>
                <p className="rounded-xl bg-navy-50 p-3 text-[11px] leading-relaxed text-navy-600">{result.note}</p>
                {result.created?.length ? (
                  <div className="space-y-2">
                    {result.created.map((p) => (
                      <Link
                        key={p._id}
                        to={`/properties/${p.slug || p._id}`}
                        className={cn('flex items-center gap-2 rounded-xl border border-navy-100 p-3 transition hover:border-brand-200 hover:bg-brand-50/40')}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-navy-900">{p.title}</span>
                          <span className="block truncate text-[10px] text-navy-500">{p.city}{p.state ? `, ${p.state}` : ''} · {titleCase(p.type)} · {p.status}</span>
                        </span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={Search} title="No new listings saved" description="Try a broader query, another city, or check whether the places were already imported." />
                )}
                {result.skipped?.length > 0 && (
                  <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
                    <p className="text-[11px] font-bold text-amber-800">Already in PropertyHub</p>
                    <ul className="mt-1.5 space-y-1 text-[11px] text-amber-700">
                      {result.skipped.slice(0, 6).map((s) => <li key={s.title}>{s.title}</li>)}
                    </ul>
                  </div>
                )}
                {result.created?.some((p) => p.url) && (
                  <a href={result.created.find((p) => p.url).url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700">
                    View source on Google Maps <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
