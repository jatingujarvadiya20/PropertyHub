import { useCallback, useEffect, useState } from 'react';
import {
  Heart, RefreshCw, GitCompareArrows, ArrowRight, Sparkles, Trash2, Building2,
} from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useCompare } from '../../context/CompareContext';
import {
  PageHeader, Button, Card, EmptyState, Alert, StatCard, Badge,
} from '../../components/ui/Primitives';
import { ConfirmDialog } from '../../components/ui/Modal';
import { PropertyCard } from '../../components/property/PropertyCard';
import { formatINR, formatDate, propertyAddress, titleCase } from '../../lib/utils';

export default function FavoritesPage() {
  const toast = useToast();
  const compare = useCompare();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [removing, setRemoving] = useState(null);
  const [view, setView] = useState('grid');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/favorites');
      setRows(res.data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const remove = async (favorite) => {
    const property = favorite.property || favorite;
    setBusy(property._id);
    try {
      const res = await api.post(`/favorites/${property._id}`);
      if (res.data.data?.isFavorite !== false) {
        await api.delete(`/favorites/${property._id}`).catch(() => {});
      }
      toast.success('Removed from saved homes');
      setRemoving(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const properties = rows.map((f) => f.property).filter(Boolean);
  const rentals = properties.filter((p) => p.category === 'rent');
  const sales = properties.filter((p) => p.category === 'sale');
  const avgRent = rentals.length
    ? Math.round(rentals.reduce((sum, p) => sum + Number(p.rent || 0), 0) / rentals.length)
    : 0;

  return (
    <div>
      <PageHeader
        title="Saved homes"
        description="Your shortlist of properties. Compare them side by side, revisit details or remove ones you no longer need."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            <Button size="sm" variant={view === 'grid' ? 'primary' : 'outline'} icon={Heart} onClick={() => setView(view === 'grid' ? 'list' : 'grid')}>
              {view === 'grid' ? 'List view' : 'Card view'}
            </Button>
          </>
        }
      />

      {error && <Alert tone="error" className="mb-4" title="Could not load saved homes">{error}</Alert>}

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Saved homes" value={properties.length} icon={Heart} tone="rose" />
        <StatCard label="Rentals" value={rentals.length} icon={Building2} tone="brand" />
        <StatCard label="For sale" value={sales.length} icon={Building2} tone="violet" />
        <StatCard label="Average rent" value={formatINR(avgRent)} icon={Sparkles} tone="emerald" hint="Across saved rentals" />
      </div>

      {compare.items.length > 0 && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-bold text-navy-900">{compare.items.length} propert{compare.items.length === 1 ? 'y' : 'ies'} in comparison</p>
            <p className="text-xs text-navy-500">Compare price, area, amenities and location in one view.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={compare.clear}>Clear</Button>
            <Button size="sm" icon={GitCompareArrows} to="/compare">Compare now</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-80 rounded-2xl" />)}
        </div>
      ) : properties.length === 0 ? (
        <Card>
          <EmptyState
            icon={Heart}
            title="No saved homes yet"
            description="Tap the heart on any listing in the marketplace to keep it here. Save a few homes to compare them side by side."
            action={<Button to="/properties" iconRight={ArrowRight}>Browse properties</Button>}
          />
        </Card>
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((fav, idx) => {
            const property = fav.property;
            if (!property) return null;
            return (
              <div key={fav._id || property._id} className="relative">
                <PropertyCard property={{ ...property, isFavorite: true }} />
                <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-navy-400">
                  <span>Saved {formatDate(fav.createdAt)}</span>
                  <button type="button" onClick={() => setRemoving(fav)} disabled={busy === property._id} className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:text-rose-700">
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="divide-y divide-navy-100">
          {rows.map((fav) => {
            const p = fav.property;
            if (!p) return null;
            return (
              <div key={fav._id || p._id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-navy-900">{p.title}</p>
                  <p className="text-[11px] text-navy-500">{propertyAddress(p)}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-navy-500">
                    <Badge tone="brand" size="sm">{titleCase(p.category)}</Badge>
                    <span>{formatINR(p.category === 'rent' ? p.rent : p.price)}{p.category === 'rent' ? '/mo' : ''}</span>
                    <span>{p.bedrooms || 0} BHK · {Number(p.area || 0).toLocaleString('en-IN')} sqft</span>
                    <span>Saved {formatDate(fav.createdAt)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button to={`/properties/${p.slug || p._id}`} variant="outline" size="sm" iconRight={ArrowRight}>View</Button>
                  <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setRemoving(fav)} disabled={busy === p._id}>Remove</Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove(removing)}
        loading={Boolean(busy)}
        title="Remove from saved homes?"
        confirmLabel="Remove"
        tone="danger"
        description={`“${removing?.property?.title}” will be removed from your shortlist. You can save it again later.`}
      />
    </div>
  );
}
