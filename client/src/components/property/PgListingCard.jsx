import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, BedDouble, Heart, MapPin, Star, Users, UtensilsCrossed,
  ShieldCheck, GraduationCap, BriefcaseBusiness, Radio, ArrowLeftRight,
} from 'lucide-react';
import { cn, formatINR, getCover } from '../../lib/utils';
import { Badge, StarRating } from '../ui/Primitives';
import { PropertyPlaceholder } from '../Brand';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCompare } from '../../context/CompareContext';
import { useInView } from '../../hooks/useInView';
import api from '../../lib/api';

const ROOM_LABELS = { single: 'Single', double: '2-sharing', triple: '3-sharing', dormitory: 'Dormitory' };
const GENDER_LABELS = { boys: 'Boys', girls: 'Girls', coed: 'Co-ed', unisex: 'Unisex' };
const FOOD_LABELS = { veg: 'Veg', nonveg: 'Non-veg', both: 'Veg + Non-veg', none: 'No food' };
const AUDIENCE_LABELS = { student: 'Students', worker: 'Professionals', employee: 'Employees' };

const NEARBY_ICONS = { college: GraduationCap, school: GraduationCap, workplace: BriefcaseBusiness, transport: MapPin };

export function PgListingCard({ listing, className, compact }) {
  const { user } = useAuth();
  const toast = useToast();
  const compare = useCompare();
  const [favorite, setFavorite] = useState(Boolean(listing.isFavorite));
  const [busy, setBusy] = useState(false);
  const [ref, inView] = useInView();

  const isLive = listing.source !== 'catalog';
  const href = isLive
    ? listing.url || '#'
    : `/pg/${listing.slug || listing._id}`;
  const cover = listing.coverImage || getCover(listing);
  const details = listing.pgDetails || {};
  const audience = (details.idealFor || []).map((a) => AUDIENCE_LABELS[a] || a);
  const near = (listing.nearby || []).find((n) => ['college', 'school', 'workplace'].includes(n.type));
  const NearIcon = near ? NEARBY_ICONS[near.type] || MapPin : MapPin;
  const rent = Number(listing.rent || 0);

  const toggleFavorite = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isLive) return toast.info('Open this live listing to save it with your provider.');
    if (!user) return toast.info('Sign in to save PG shortlists.');
    setBusy(true);
    try {
      const res = await api.post(`/favorites/${listing._id}`);
      setFavorite(res.data.data.isFavorite);
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const props = isLive && href !== '#'
    ? { href, target: '_blank', rel: 'noreferrer' }
    : { to: href };

  return (
    <div ref={ref} className={cn('property-reveal h-full', inView && 'is-visible', className)}>
      <Link
        {...props}
        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft transition-all duration-300 ease-out hover:-translate-y-2 hover:border-brand-200 hover:shadow-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
          {cover ? (
            <img src={cover} alt={listing.name || listing.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.09]" />
          ) : (
            <PropertyPlaceholder />
          )}
          <span aria-hidden="true" className="property-shine pointer-events-none absolute inset-y-0 -left-1/3 z-10 w-2/3" />
          <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-navy-800 shadow-sm backdrop-blur">
                {isLive ? 'Live result' : 'PG / Co-living'}
              </span>
              {details.genderPolicy && (
                <span className="rounded-full bg-navy-900/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm backdrop-blur">
                  {GENDER_LABELS[details.genderPolicy] || details.genderPolicy}
                </span>
              )}
            </div>
            {!isLive && !compact && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!compare.has(listing._id) && compare.items.length >= 4) {
                      toast.warning('You can compare up to 4 listings at a time.');
                      return;
                    }
                    compare.toggle(listing);
                    toast.success(compare.has(listing._id) ? 'Removed from comparison' : 'Added to comparison');
                  }}
                  aria-label="Add to comparison"
                  className={cn(
                    'grid h-8 w-8 place-items-center rounded-full bg-white/95 text-navy-600 shadow-sm backdrop-blur transition-all duration-200 hover:scale-110 hover:text-brand-600 active:scale-95',
                    compare.has(listing._id) && 'bg-brand-600 text-white hover:bg-brand-700 hover:text-white'
                  )}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleFavorite}
                  disabled={busy}
                  aria-label="Save PG"
                  className={cn(
                    'grid h-8 w-8 place-items-center rounded-full bg-white/95 text-navy-600 shadow-sm backdrop-blur transition-all duration-200 hover:scale-110 hover:text-rose-500 active:scale-95 disabled:opacity-60',
                    favorite && 'bg-rose-500 text-white hover:bg-rose-600 hover:text-white'
                  )}
                >
                  <Heart className={cn('h-3.5 w-3.5', favorite && 'fill-current')} />
                </button>
              </div>
            )}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-navy-950/75 to-transparent p-3 pt-10">
            <div className="text-white">
              <p className="font-display text-lg font-extrabold leading-tight drop-shadow-sm">
                {rent > 0 ? `${formatINR(rent)} /mo` : 'Price on request'}
              </p>
              {listing.deposit > 0 && <p className="text-[10px] font-medium text-white/80">Deposit {formatINR(listing.deposit, { compact: true })}</p>}
            </div>
            {Number(listing.rating) > 0 && <StarRating value={Number(listing.rating)} className="rounded-full bg-white/95 px-2 py-1" showValue />}
          </div>
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-20 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-brand-500 via-cyan-400 to-brand-600 transition-transform duration-500 ease-out group-hover:scale-x-100" />
        </div>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 font-display text-[15px] font-bold text-navy-900 transition-colors duration-300 group-hover:text-brand-700">{listing.name || listing.title}</h3>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-navy-300 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-1 group-hover:text-brand-600" />
          </div>
          <p className="mt-1 flex items-center gap-1 text-xs text-navy-500">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-1">
              {[listing.address?.city || listing.city, listing.address?.state || listing.state].filter(Boolean).join(', ') || listing.address || 'Location available on request'}
            </span>
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-navy-100 pt-3 text-xs text-navy-600">
            {ROOM_LABELS[details.roomType] && <span className="inline-flex items-center gap-1"><BedDouble className="h-3.5 w-3.5 text-navy-400" />{ROOM_LABELS[details.roomType]}</span>}
            {FOOD_LABELS[details.food] && <span className="inline-flex items-center gap-1"><UtensilsCrossed className="h-3.5 w-3.5 text-navy-400" />{FOOD_LABELS[details.food]}</span>}
            {Number(details.availableBeds) > 0 && <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-navy-400" />{details.availableBeds} beds free</span>}
            {near?.name && <span className="inline-flex min-w-0 items-center gap-1"><NearIcon className="h-3.5 w-3.5 shrink-0 text-navy-400" /><span className="truncate">{near.name}{near.distanceKm ? ` · ${near.distanceKm} km` : ''}</span></span>}
            {isLive && Number(listing.reviews) > 0 && <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 text-amber-500" />{listing.reviews} reviews</span>}
          </div>

          {!compact && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {audience.slice(0, 2).map((a) => <Badge key={a} tone="blue" size="sm">{a}</Badge>)}
                <Badge tone={isLive ? 'amber' : 'emerald'} size="sm" dot className="inline-flex items-center gap-1">
                  {isLive ? <Radio className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                  {isLive ? listing.sourceLabel || 'Live place' : 'Catalog PG'}
                </Badge>
              </div>
              {listing.availability && <Badge status={listing.availability} size="sm">{listing.availability}</Badge>}
            </div>
          )}
          {!isLive && <p className="mt-2 text-[10px] text-navy-400">Demo catalog listing · verify room availability before booking.</p>}
        </div>
      </Link>
    </div>
  );
}

export function PgListingSkeleton() {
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

export default PgListingCard;
