import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, Bath, Maximize, MapPin, Heart, GitCompareArrows, BadgeCheck, Sparkles, Eye, ArrowUpRight, Users } from 'lucide-react';
import { cn, formatPrice, getCover, propertyAddress, PROPERTY_TYPE_LABELS, formatINR } from '../../lib/utils';
import { Badge, StarRating } from '../ui/Primitives';
import { PropertyPlaceholder } from '../Brand';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCompare } from '../../context/CompareContext';
import { useInView } from '../../hooks/useInView';

export function PropertyCard({ property, className, compact, showActions = true, href }) {
  const { user } = useAuth();
  const toast = useToast();
  const compare = useCompare();
  const [favorite, setFavorite] = useState(Boolean(property.isFavorite));
  const [busy, setBusy] = useState(false);
  const [revealRef, inView] = useInView();
  const cover = getCover(property);
  const isRent = property.category === 'rent' || (!property.price && property.rent);
  const to = href || `/properties/${property.slug || property._id}`;

  const toggleFavorite = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.info('Sign in to save properties to your shortlist.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post(`/favorites/${property._id}`);
      setFavorite(res.data.data.isFavorite);
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleCompare = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!compare.has(property._id) && compare.items.length >= 4) {
      toast.warning('You can compare up to 4 properties at a time.');
      return;
    }
    compare.toggle(property);
    toast.success(compare.has(property._id) ? 'Removed from comparison' : 'Added to comparison');
  };

  return (
    <div ref={revealRef} className={cn('property-reveal h-full', inView && 'is-visible', className)}>
      <Link
        to={to}
        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft transition-all duration-300 ease-out hover:-translate-y-2 hover:border-brand-200 hover:shadow-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
          {cover ? (
            <img
              src={cover}
              alt={property.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.09]"
            />
          ) : (
            <PropertyPlaceholder />
          )}
          <span aria-hidden="true" className="property-shine pointer-events-none absolute inset-y-0 -left-1/3 z-10 w-2/3" />
          <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-navy-800 shadow-sm backdrop-blur transition-transform duration-300 group-hover:-translate-y-0.5">
                For {property.type === 'pg' ? 'PG' : property.category === 'rent' ? 'rent' : property.category === 'sale' ? 'sale' : 'lease'}
              </span>
              {property.featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm transition-transform duration-300 group-hover:-translate-y-0.5">
                  <Sparkles className="h-3 w-3" /> Featured
                </span>
              )}
              {property.source?.provider === 'google' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
                  <BadgeCheck className="h-3 w-3" /> Google place
                </span>
              )}
              {property.source?.provider === 'seed' && (
                <span className="rounded-full bg-navy-900/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm backdrop-blur">Demo</span>
              )}
            </div>
            {showActions && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={toggleCompare}
                  aria-label="Add to comparison"
                  className={cn(
                    'grid h-8 w-8 place-items-center rounded-full bg-white/95 text-navy-600 shadow-sm backdrop-blur transition-all duration-200 hover:scale-110 hover:bg-white hover:text-brand-600 active:scale-95',
                    compare.has(property._id) && 'bg-brand-600 text-white hover:bg-brand-700 hover:text-white'
                  )}
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleFavorite}
                  disabled={busy}
                  aria-label="Save property"
                  className={cn(
                    'grid h-8 w-8 place-items-center rounded-full bg-white/95 text-navy-600 shadow-sm backdrop-blur transition-all duration-200 hover:scale-110 hover:bg-white hover:text-rose-500 active:scale-95 disabled:opacity-60',
                    favorite && 'bg-rose-500 text-white hover:bg-rose-600 hover:text-white'
                  )}
                >
                  <Heart className={cn('h-3.5 w-3.5', favorite && 'fill-current')} />
                </button>
              </div>
            )}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-navy-950/70 to-transparent p-3 pt-10">
            <div className="text-white">
              <p className="font-display text-lg font-extrabold leading-tight drop-shadow-sm">{formatPrice(property)}</p>
              {isRent && property.deposit > 0 && <p className="text-[10px] font-medium text-white/80">Deposit {formatINR(property.deposit, { compact: true })}</p>}
            </div>
            {property.rating > 0 && <StarRating value={property.rating} className="rounded-full bg-white/95 px-2 py-1" showValue />}
          </div>
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-20 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-brand-500 via-cyan-400 to-brand-600 transition-transform duration-500 ease-out group-hover:scale-x-100" />
        </div>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 font-display text-[15px] font-bold text-navy-900 transition-colors duration-300 group-hover:text-brand-700">{property.title}</h3>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-navy-300 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-1 group-hover:text-brand-600" />
          </div>
          <p className="mt-1 flex items-center gap-1 text-xs text-navy-500">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-1">{property.address?.city ? `${property.address.city}${property.address.state ? `, ${property.address.state}` : ''}` : propertyAddress(property) || 'Location available on request'}</span>
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-navy-100 pt-3 text-xs text-navy-600">
            {property.type === 'pg' && property.pgDetails?.roomType && (
              <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-navy-400" />{property.pgDetails.roomType.replace('_', ' ')} room</span>
            )}
            {property.type === 'pg' && Number(property.pgDetails?.availableBeds) > 0 && (
              <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-navy-400" />{property.pgDetails.availableBeds} beds free</span>
            )}
            {property.bedrooms > 0 && (
              <span className="inline-flex items-center gap-1"><BedDouble className="h-3.5 w-3.5 text-navy-400" />{property.bedrooms} BHK</span>
            )}
            {property.bathrooms > 0 && (
              <span className="inline-flex items-center gap-1"><Bath className="h-3.5 w-3.5 text-navy-400" />{property.bathrooms} bath</span>
            )}
            <span className="inline-flex items-center gap-1"><Maximize className="h-3.5 w-3.5 text-navy-400" />{Number(property.area || 0).toLocaleString('en-IN')} sqft</span>
          </div>

          {!compact && (
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Badge tone="slate" size="sm">{PROPERTY_TYPE_LABELS[property.type] || property.type}</Badge>
                <Badge status={property.availability} size="sm" dot>{property.availability}</Badge>
              </div>
              {property.views > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] text-navy-400"><Eye className="h-3 w-3" />{property.views.toLocaleString('en-IN')}</span>
              )}
            </div>
          )}
          {property.owner?.name && !compact && (
            <div className="mt-3 flex items-center gap-1.5 border-t border-navy-100 pt-2.5 text-[11px] text-navy-500">
              <BadgeCheck className="h-3.5 w-3.5 text-brand-500" />
              Listed by <span className="font-semibold text-navy-700">{property.owner.name}</span>
            </div>
          )}
        </div>
      </Link>
    </div>
  );
}

export function PropertyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft">
      <div className="skeleton aspect-[16/10] w-full" />
      <div className="space-y-2 p-4">
        <div className="skeleton h-4 w-4/5" />
        <div className="skeleton h-3 w-1/2" />
        <div className="skeleton h-3 w-2/3" />
      </div>
    </div>
  );
}

export default PropertyCard;
