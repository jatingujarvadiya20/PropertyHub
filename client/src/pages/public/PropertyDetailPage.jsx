import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  MapPin, BedDouble, Bath, Maximize, Building2, Calendar, Car, PawPrint, Sofa, Layers, Compass,
  Heart, GitCompareArrows, Share2, QrCode, Phone, Mail, MessageSquare, CalendarPlus, FileText,
  CheckCircle2, ShieldCheck, Sparkles, ArrowLeft, Star, ChevronLeft, ChevronRight, Copy, X,
  School, Hospital, TrainFront, ShoppingBag, Trees, Home as HomeIcon, BadgeCheck, Clock, Eye,
  Users, UtensilsCrossed, GraduationCap, BriefcaseBusiness, Radio, Info,
} from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCompare } from '../../context/CompareContext';
import { PropertyCard } from '../../components/property/PropertyCard';
import { MapEmbed } from '../../components/property/MapEmbed';
import { PropertyPlaceholder } from '../../components/Brand';
import { Button, Badge, Avatar, StarRating, Input, Textarea, Select, Checkbox, Alert, EmptyState, LoadingScreen, SectionTitle, InfoRow } from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { cn, formatINR, formatDate, getCover, propertyAddress, PROPERTY_TYPE_LABELS, titleCase, statusTone, toDateTimeInput, toDateInput } from '../../lib/utils';
import { dateRule, emailRule, numberRule, requiredRule } from '../../lib/validation';

const NEARBY_ICONS = { school: School, college: GraduationCap, workplace: BriefcaseBusiness, hospital: Hospital, transport: TrainFront, shopping: ShoppingBag, park: Trees, other: MapPin };

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'amenities', label: 'Amenities' },
  { value: 'location', label: 'Location' },
  { value: 'reviews', label: 'Reviews' },
];

export default function PropertyDetailPage() {
  const { idOrSlug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const compare = useCompare();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeImage, setActiveImage] = useState(0);
  const [tab, setTab] = useState('overview');
  const [favorite, setFavorite] = useState(false);
  const [modal, setModal] = useState(null);
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const inquiryForm = useForm({ defaultValues: { name: '', email: '', phone: '', message: '', type: 'info' } });
  const visitForm = useForm({ defaultValues: { scheduledAt: '', durationMinutes: 30, mode: 'in_person', notes: '' } });
  const applyForm = useForm({ defaultValues: { message: '', moveInDate: '', leaseTermMonths: 11, occupants: 1, employer: '', jobTitle: '', monthlyIncome: '' } });
  const reviewForm = useForm({ defaultValues: { rating: 5, title: '', comment: '' } });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/properties/${idOrSlug}`);
      setData(res.data.data);
      setFavorite(res.data.data.isFavorite);
      inquiryForm.setValue('name', user?.name || '');
      inquiryForm.setValue('email', user?.email || '');
      inquiryForm.setValue('phone', user?.phone || '');
      visitForm.setValue('scheduledAt', toDateTimeInput(new Date(Date.now() + 2 * 86400000)));
      applyForm.setValue('moveInDate', toDateInput(new Date(Date.now() + 21 * 86400000)));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idOrSlug]);

  const property = data?.property;
  const images = property?.images?.length ? property.images : [];
  const cover = getCover(property);
  const isRent = property?.category === 'rent' || (!property?.price && property?.rent);
  const isPg = property?.type === 'pg';
  const pg = property?.pgDetails || {};
  const canApply = property && ['rent', 'commercial'].includes(property.category) && property.availability === 'available' && property.status === 'approved';
  const isOwn = property && user && [property.owner?._id, property.agent?._id].includes(user._id);

  const copyLink = async () => {
    await navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    toast.success('Listing link copied');
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleFavorite = async () => {
    if (!user) return toast.info('Sign in to save this property.');
    try {
      const res = await api.post(`/favorites/${property._id}`);
      setFavorite(res.data.data.isFavorite);
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openQr = async () => {
    try {
      const res = await api.get(`/properties/${property._id}/qr`);
      setQr(res.data.data);
      setModal('qr');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const startChat = async () => {
    if (!user) return navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
    const target = property.agent?._id || property.owner?._id;
    try {
      const res = await api.post('/conversations', { userId: target, propertyId: property._id, subject: `About ${property.title}` });
      navigate(`/dashboard/messages?conversation=${res.data.data._id}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const submitInquiry = async (values) => {
    setSubmitting(true);
    setFormError('');
    try {
      await api.post('/inquiries', { ...values, property: property._id, type: values.type });
      toast.success('Your inquiry has been sent. The listing team will respond shortly.');
      setModal(null);
      inquiryForm.reset({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '', message: '', type: 'info' });
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const submitVisit = async (values) => {
    if (!user) return navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
    setSubmitting(true);
    setFormError('');
    try {
      await api.post('/appointments', {
        property: property._id,
        scheduledAt: new Date(values.scheduledAt).toISOString(),
        durationMinutes: Number(values.durationMinutes),
        mode: values.mode,
        notes: values.notes,
      });
      toast.success('Visit requested. You will be notified once confirmed.');
      setModal(null);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const submitApplication = async (values) => {
    if (!user) return navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
    setSubmitting(true);
    setFormError('');
    try {
      await api.post('/applications', {
        property: property._id,
        message: values.message,
        moveInDate: values.moveInDate ? new Date(values.moveInDate).toISOString() : undefined,
        leaseTermMonths: Number(values.leaseTermMonths),
        occupants: Number(values.occupants),
        employment: {
          employer: values.employer,
          jobTitle: values.jobTitle,
          monthlyIncome: values.monthlyIncome ? Number(values.monthlyIncome) : undefined,
        },
      });
      toast.success('Application submitted. Track its status in your dashboard.');
      setModal(null);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const submitReview = async (values) => {
    if (!user) return navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
    setSubmitting(true);
    setFormError('');
    try {
      const res = await api.post('/reviews', { ...values, property: property._id, rating: Number(values.rating) });
      toast.success(res.data.message);
      setModal(null);
      reviewForm.reset({ rating: 5, title: '', comment: '' });
      load();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openModal = (name) => {
    setFormError('');
    setModal(name);
  };

  const facts = useMemo(() => {
    if (!property) return [];
    const pgFacts = isPg
      ? [
          { icon: Users, label: 'Room type', value: pg.roomType ? titleCase(pg.roomType) : '—' },
          { icon: Radio, label: 'Occupancy', value: pg.genderPolicy ? titleCase(pg.genderPolicy) : '—' },
          { icon: UtensilsCrossed, label: 'Food', value: pg.food ? titleCase(pg.food) : '—' },
          { icon: Users, label: 'Beds free', value: pg.availableBeds ?? '—' },
          { icon: Clock, label: 'Stay', value: pg.stayDuration ? titleCase(pg.stayDuration) : '—' },
          { icon: GraduationCap, label: 'Ideal for', value: (pg.idealFor || []).map(titleCase).join(', ') || '—' },
        ]
      : [];
    return [
      ...pgFacts,
      { icon: BedDouble, label: 'Bedrooms', value: property.bedrooms ? `${property.bedrooms} BHK` : '—' },
      { icon: Bath, label: 'Bathrooms', value: property.bathrooms || '—' },
      { icon: Maximize, label: 'Built-up area', value: `${Number(property.area || 0).toLocaleString('en-IN')} ${property.areaUnit || 'sqft'}` },
      { icon: Layers, label: 'Floor', value: property.totalFloors ? `${property.floorNumber || 0} of ${property.totalFloors}` : property.floorNumber || '—' },
      { icon: Sofa, label: 'Furnishing', value: titleCase(property.furnishing) },
      { icon: Car, label: 'Parking', value: property.parking ? `${property.parking} covered` : 'None' },
      { icon: PawPrint, label: 'Pet friendly', value: property.petFriendly ? 'Yes' : 'No' },
      { icon: Compass, label: 'Facing', value: property.facing ? titleCase(property.facing) : '—' },
    ];
  }, [property, isPg, pg]);

  if (loading) return <LoadingScreen label="Loading property details…" />;
  if (error || !property) {
    return (
      <div className="container-page py-20">
        <EmptyState icon={HomeIcon} title="Property not found" description={error || 'This listing may have been removed or is no longer published.'} action={<Button to="/properties">Browse all properties</Button>} />
      </div>
    );
  }

  const nearby = property.nearby || [];

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-navy-500">
        <Link to="/" className="hover:text-brand-600">Home</Link>
        <span>/</span>
        <Link to={isPg ? '/pg' : `/properties?category=${property.category}`} className="hover:text-brand-600">{isPg ? 'PG / Co-living' : titleCase(property.category)}</Link>
        <span>/</span>
        <span className="line-clamp-1 font-medium text-navy-800">{property.title}</span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue">{isPg ? 'PG / Co-living' : property.category === 'rent' ? 'For rent' : property.category === 'sale' ? 'For sale' : 'Commercial'}</Badge>
            <Badge status={property.availability} dot>{property.availability}</Badge>
            <Badge tone="slate">{PROPERTY_TYPE_LABELS[property.type] || property.type}</Badge>
            {property.featured && <Badge tone="amber" dot>Featured</Badge>}
            <span className="text-[11px] text-navy-400">ID {property.propertyId}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-tight text-navy-900 sm:text-3xl">{property.title}</h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-navy-500">
            <MapPin className="h-4 w-4 text-brand-500" /> {propertyAddress(property)}
            {property.address?.landmark && <span className="text-navy-400">· {property.address.landmark}</span>}
          </p>
          {isPg && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
              <Info className="h-3.5 w-3.5 shrink-0" />
              Demo catalog listing · room availability and rent should be confirmed with the property before booking.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" icon={copied ? CheckCircle2 : Share2} onClick={copyLink}>{copied ? 'Copied' : 'Share'}</Button>
          <Button variant="outline" size="sm" icon={QrCode} onClick={openQr}>QR</Button>
          <Button variant="outline" size="sm" icon={GitCompareArrows} onClick={() => { compare.toggle(property); toast.success(compare.has(property._id) ? 'Removed from comparison' : 'Added to comparison'); }}>
            {compare.has(property._id) ? 'In compare' : 'Compare'}
          </Button>
          <Button variant={favorite ? 'danger-soft' : 'outline'} size="sm" icon={Heart} onClick={toggleFavorite} className={favorite ? '' : ''}>
            {favorite ? 'Saved' : 'Save'}
          </Button>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.65fr_1fr]">
        <div>
          {/* GALLERY */}
          <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft">
            <div className="relative aspect-[16/10] bg-navy-100">
              {images.length ? (
                <img src={images[activeImage]?.url || cover} alt={`${property.title} — view ${activeImage + 1}`} className="h-full w-full object-cover" />
              ) : (
                <PropertyPlaceholder />
              )}
              <div className="absolute left-3 top-3 flex gap-1.5">
                <span className="rounded-full bg-navy-950/70 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur"><Eye className="mr-1 inline h-3 w-3" />{Number(property.views || 0).toLocaleString('en-IN')} views</span>
              </div>
              {images.length > 1 && (
                <>
                  <button type="button" onClick={() => setActiveImage((i) => (i - 1 + images.length) % images.length)} className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy-700 shadow-sm backdrop-blur hover:bg-white" aria-label="Previous image">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setActiveImage((i) => (i + 1) % images.length)} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy-700 shadow-sm backdrop-blur hover:bg-white" aria-label="Next image">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute bottom-3 right-3 rounded-full bg-navy-950/70 px-2.5 py-1 text-[10px] font-semibold text-white">{activeImage + 1} / {images.length}</span>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto p-2.5">
                {images.map((img, i) => (
                  <button key={img._id || img.url} type="button" onClick={() => setActiveImage(i)} className={cn('relative h-16 w-24 shrink-0 snap-start overflow-hidden rounded-lg border-2 transition', i === activeImage ? 'border-brand-500' : 'border-transparent opacity-70 hover:opacity-100')}>
                    <img src={img.url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* TABS */}
          <div className="mt-6 flex snap-x snap-mandatory gap-1 overflow-x-auto rounded-xl border border-navy-100 bg-white p-1">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTab(t.value)}
                className={cn('flex-1 shrink-0 snap-start rounded-lg px-3 py-2 text-[13px] font-semibold transition sm:px-4', tab === t.value ? 'bg-navy-900 text-white' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-800')}
              >
                {t.label}{t.value === 'reviews' && ` (${data.reviews?.length || 0})`}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <div className="mt-4 space-y-5">
              <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
                <h2 className="font-display text-lg font-extrabold text-navy-900">About this property</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-navy-600">{property.description}</p>
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {facts.map((f) => (
                    <div key={f.label} className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
                      <f.icon className="h-4 w-4 text-brand-600" />
                      <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-navy-400">{f.label}</p>
                      <p className="text-sm font-bold text-navy-900">{f.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
                  <h3 className="text-sm font-bold text-navy-900">Rent & charges</h3>
                  <div className="mt-2 divide-y divide-navy-100">
                    <InfoRow label={isRent ? 'Monthly rent' : 'Sale price'} value={formatINR(isRent ? property.rent : property.price)} />
                    {isRent && <InfoRow label="Security deposit" value={formatINR(property.deposit)} />}
                    {property.maintenanceCharge > 0 && <InfoRow label="Maintenance" value={`${formatINR(property.maintenanceCharge)}/mo`} />}
                    {property.serviceCharge > 0 && <InfoRow label="Platform service charge" value={formatINR(property.serviceCharge)} />}
                    <InfoRow label="Available from" value={formatDate(property.availableFrom)} />
                    <InfoRow label="Negotiable" value={property.negotiable ? 'Yes' : 'As listed'} />
                  </div>
                </div>
                <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
                  <h3 className="text-sm font-bold text-navy-900">Trust & verification</h3>
                  <ul className="mt-3 space-y-2.5 text-xs text-navy-600">
                    {property.source?.provider === 'google' && (
                      <li className="flex items-start gap-2"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> Place details and photos imported from Google Maps. Confirm current price and availability with the property.</li>
                    )}
                    {property.source?.provider === 'seed' && (
                      <li className="flex items-start gap-2"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> Demo catalog listing for exploring PropertyHub — not verified live inventory.</li>
                    )}
                    <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> Listing reviewed and approved by the PropertyHub moderation team.</li>
                    <li className="flex items-start gap-2"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> Owner identity and contact details are verified.</li>
                    <li className="flex items-start gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" /> Digital rental agreement and receipts generated on-platform.</li>
                    <li className="flex items-start gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> Secure payments with signature verification.</li>
                  </ul>
                  <p className="mt-3 rounded-lg bg-navy-50 px-3 py-2 text-[11px] text-navy-500">Never pay a deposit outside the platform or before signing an agreement.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'amenities' && (
            <div className="mt-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
              <h2 className="font-display text-lg font-extrabold text-navy-900">Amenities & features</h2>
              {property.amenities?.length ? (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {property.amenities.map((a) => (
                    <div key={a} className="flex items-center gap-2 rounded-xl border border-navy-100 bg-navy-50/40 px-3 py-2.5 text-sm text-navy-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> {a}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-navy-500">No amenities have been listed for this property.</p>
              )}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <InfoRow label="Furnishing" value={titleCase(property.furnishing)} className="rounded-lg bg-navy-50/50 px-3" />
                <InfoRow label="Year built" value={property.yearBuilt || '—'} className="rounded-lg bg-navy-50/50 px-3" />
                <InfoRow label="Balconies" value={property.balconies || 0} className="rounded-lg bg-navy-50/50 px-3" />
                <InfoRow label="Pet friendly" value={property.petFriendly ? 'Yes' : 'No'} className="rounded-lg bg-navy-50/50 px-3" />
              </div>
            </div>
          )}

          {tab === 'location' && (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-navy-100 bg-white p-3 shadow-soft">
                <MapEmbed lat={property.location?.coordinates?.[1]} lng={property.location?.coordinates?.[0]} label={property.title} height={360} />
              </div>
              <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
                <h3 className="text-sm font-bold text-navy-900">What's nearby</h3>
                {nearby.length ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {nearby.map((n, i) => {
                      const Icon = NEARBY_ICONS[n.type] || MapPin;
                      return (
                        <div key={`${n.name}-${i}`} className="flex items-center gap-3 rounded-xl border border-navy-100 px-3 py-2.5">
                          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon className="h-4 w-4" /></span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-navy-900">{n.name}</p>
                            <p className="text-[10px] capitalize text-navy-500">{n.type} · {n.distanceKm} km</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-navy-500">Nearby landmarks have not been added yet.</p>
                )}
                <div className="mt-4 rounded-xl bg-navy-50 p-3 text-xs text-navy-600">
                  <p className="font-semibold text-navy-800">Full address</p>
                  <p className="mt-0.5">{propertyAddress(property)}</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'reviews' && (
            <div className="mt-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-navy-900">Customer & visitor reviews</h2>
                  <div className="mt-1 flex items-center gap-2">
                    <StarRating value={property.rating} size="md" showValue />
                    <span className="text-xs text-navy-500">{property.reviewCount || 0} review{(property.reviewCount || 0) === 1 ? '' : 's'}</span>
                  </div>
                </div>
                {!isOwn && <Button size="sm" variant="outline" icon={Star} onClick={() => openModal('review')}>Write a review</Button>}
              </div>
              {data.reviews?.length ? (
                <div className="mt-4 space-y-4">
                  {data.reviews.map((r) => (
                    <div key={r._id} className="rounded-xl border border-navy-100 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar user={r.user} size="sm" />
                          <div>
                            <p className="flex items-center gap-1 text-xs font-bold text-navy-900">{r.user?.name || 'Verified user'} {r.isVerifiedTenant && <Badge tone="emerald" size="sm">Verified customer</Badge>}</p>
                            <p className="text-[10px] text-navy-400">{formatDate(r.createdAt)}</p>
                          </div>
                        </div>
                        <StarRating value={r.rating} />
                      </div>
                      {r.title && <p className="mt-2 text-sm font-semibold text-navy-900">{r.title}</p>}
                      <p className="mt-1 text-sm leading-relaxed text-navy-600">{r.comment}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon={Star} title="No reviews yet" description="Be the first to share your experience with this property." className="py-8" />
              )}
            </div>
          )}

          {data.similar?.length > 0 && (
            <div className="mt-8">
              <SectionTitle title="Similar properties" description="Hand-picked alternatives you may like." />
              <div className="grid gap-4 sm:grid-cols-2">
                {data.similar.map((p) => <PropertyCard key={p._id} property={p} compact href={p.type === 'pg' ? `/pg/${p.slug || p._id}` : undefined} />)}
              </div>
            </div>
          )}
        </div>

        {/* SIDEBAR */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
            <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">{isRent ? 'Monthly rent' : 'Sale price'}</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-navy-900">
              {formatINR(isRent ? property.rent : property.price)}
              {isRent && <span className="text-sm font-semibold text-navy-400">/mo</span>}
            </p>
            {isRent && property.deposit > 0 && <p className="mt-1 text-xs text-navy-500">Security deposit {formatINR(property.deposit)}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge status={property.availability} dot>{property.availability}</Badge>
              {property.rating > 0 && <Badge tone="amber">★ {Number(property.rating).toFixed(1)}</Badge>}
              <Badge tone="slate">{titleCase(property.furnishing)}</Badge>
            </div>

            <div className="mt-4 space-y-2">
              {canApply ? (
                <Button fullWidth size="lg" icon={FileText} onClick={() => openModal('apply')}>{isPg ? 'Apply for this PG' : 'Apply for this home'}</Button>
              ) : isOwn ? (
                <Button fullWidth size="lg" variant="secondary" icon={Building2} to="/dashboard/properties">Manage this listing</Button>
              ) : (
                <Alert tone="slate" className="text-xs">This property is currently {property.availability}. You can still ask a question or request a visit.</Alert>
              )}
              <Button fullWidth variant="outline" icon={CalendarPlus} onClick={() => openModal('visit')}>Schedule a visit</Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="soft" icon={MessageSquare} onClick={startChat}>Message</Button>
                <Button variant="outline" icon={Phone} href={`tel:${property.owner?.phone || ''}`}>Call</Button>
              </div>
            </div>
            <button type="button" onClick={() => openModal('inquiry')} className="mt-3 w-full text-center text-xs font-semibold text-brand-600 hover:text-brand-700">
              Ask a question instead
            </button>
          </div>

          <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
            <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Listed by</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar user={property.agent || property.owner} size="lg" />
              <div className="min-w-0">
                <p className="flex items-center gap-1 truncate text-sm font-bold text-navy-900">{(property.agent || property.owner)?.name} <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-brand-500" /></p>
                <p className="text-[11px] capitalize text-navy-500">{property.agent ? 'Verified agent' : 'Property owner'}{(property.agent || property.owner)?.company ? ` · ${(property.agent || property.owner).company}` : ''}</p>
                {(property.agent || property.owner)?.experienceYears > 0 && <p className="text-[10px] text-navy-400">{property.agent.experienceYears} years experience</p>}
              </div>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-navy-600">
              {(property.agent || property.owner)?.phone && <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-navy-400" /> {(property.agent || property.owner).phone}</p>}
              {(property.agent || property.owner)?.email && <p className="flex items-center gap-2 truncate"><Mail className="h-3.5 w-3.5 shrink-0 text-navy-400" /> {(property.agent || property.owner).email}</p>}
              <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5 text-navy-400" /> Usually responds within a few hours</p>
            </div>
            <div className="mt-4 rounded-xl bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-800">
              <p className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="h-3.5 w-3.5" /> Protected by PropertyHub</p>
              <p className="mt-0.5 leading-snug">Pay deposits and rent on-platform to keep your transaction protected.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-soft">
            <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Property facts</p>
            <div className="mt-2 divide-y divide-navy-100">
              <InfoRow label="Type" value={PROPERTY_TYPE_LABELS[property.type] || property.type} />
              <InfoRow label="Category" value={titleCase(property.category)} />
              <InfoRow label="Area" value={`${Number(property.area || 0).toLocaleString('en-IN')} ${property.areaUnit || 'sqft'}`} />
              <InfoRow label="Bedrooms" value={property.bedrooms || '—'} />
              <InfoRow label="Bathrooms" value={property.bathrooms || '—'} />
              {isPg && (
                <>
                  <InfoRow label="Room type" value={pg.roomType ? titleCase(pg.roomType) : '—'} />
                  <InfoRow label="Occupancy" value={pg.genderPolicy ? titleCase(pg.genderPolicy) : '—'} />
                  <InfoRow label="Food" value={pg.food ? titleCase(pg.food) : '—'} />
                  <InfoRow label="Beds free" value={pg.availableBeds ?? '—'} />
                  <InfoRow label="Ideal for" value={(pg.idealFor || []).map(titleCase).join(', ') || '—'} />
                  {pg.houseRules && <InfoRow label="House rules" value={pg.houseRules} />}
                </>
              )}
              <InfoRow label="Available from" value={formatDate(property.availableFrom)} />
            </div>
          </div>
        </aside>
      </div>

      {/* MODALS */}
      <Modal open={modal === 'inquiry'} onClose={() => setModal(null)} title="Ask about this property" description="Send a question directly to the listing team.">
        <form onSubmit={inquiryForm.handleSubmit(submitInquiry)} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Your name" required error={inquiryForm.formState.errors.name?.message} {...inquiryForm.register('name', requiredRule('Name is required'))} />
            <Input label="Email" type="email" required error={inquiryForm.formState.errors.email?.message} {...inquiryForm.register('email', emailRule())} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Phone" type="tel" required error={inquiryForm.formState.errors.phone?.message} {...inquiryForm.register('phone', { required: 'Phone number is required', pattern: { value: /^[0-9+\-\s]{10,15}$/, message: 'Enter a valid phone number' } })} />
            <Select label="I'm interested in" required error={inquiryForm.formState.errors.type?.message} options={[{ value: 'info', label: 'More information' }, { value: 'visit', label: 'Scheduling a visit' }, { value: 'offer', label: 'Making an offer' }, { value: 'callback', label: 'A callback' }]} {...inquiryForm.register('type', requiredRule('Choose a reason'))} />
          </div>
          <Textarea label="Message" rows={4} required placeholder="Tell the team what you'd like to know…" error={inquiryForm.formState.errors.message?.message} {...inquiryForm.register('message', { required: 'Message is required', minLength: { value: 10, message: 'Please add a little more detail' } })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Send inquiry</Button>
          </div>
        </form>
      </Modal>

      <Modal open={modal === 'visit'} onClose={() => setModal(null)} title="Schedule a visit" description={`Choose a time to visit ${property.title}.`}>
        <form onSubmit={visitForm.handleSubmit(submitVisit)} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          {!user && <Alert tone="info">You'll be asked to sign in before the visit is requested.</Alert>}
          <Input label="Preferred date & time" type="datetime-local" required error={visitForm.formState.errors.scheduledAt?.message} {...visitForm.register('scheduledAt', dateRule({ label: 'Preferred date and time', future: true }))} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Visit mode" required error={visitForm.formState.errors.mode?.message} options={[{ value: 'in_person', label: 'In person' }, { value: 'video', label: 'Video walkthrough' }, { value: 'phone', label: 'Phone call' }]} {...visitForm.register('mode', requiredRule('Choose a visit mode'))} />
            <Select label="Duration" required error={visitForm.formState.errors.durationMinutes?.message} options={[{ value: 15, label: '15 minutes' }, { value: 30, label: '30 minutes' }, { value: 45, label: '45 minutes' }, { value: 60, label: '1 hour' }]} {...visitForm.register('durationMinutes', numberRule({ label: 'Duration', min: 15, max: 120, integer: true }))} />
          </div>
          <Textarea label="Notes (optional)" rows={3} placeholder="Anything the host should know?" {...visitForm.register('notes')} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Request visit</Button>
          </div>
        </form>
      </Modal>

      <Modal open={modal === 'apply'} onClose={() => setModal(null)} title="Rental application" description={`Apply for ${property.title}. The owner will review your application.`} size="lg">
        <form onSubmit={applyForm.handleSubmit(submitApplication)} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          {!user && <Alert tone="info">You'll be asked to sign in before submitting.</Alert>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Move-in date" type="date" required error={applyForm.formState.errors.moveInDate?.message} {...applyForm.register('moveInDate', dateRule({ label: 'Move-in date', future: true, allowToday: true }))} />
            <Input label="Lease term (months)" type="number" min={1} max={120} required error={applyForm.formState.errors.leaseTermMonths?.message} {...applyForm.register('leaseTermMonths', numberRule({ label: 'Lease term', min: 1, max: 120, integer: true }))} />
            <Input label="Occupants" type="number" min={1} max={30} required error={applyForm.formState.errors.occupants?.message} {...applyForm.register('occupants', numberRule({ label: 'Occupants', min: 1, max: 30, integer: true }))} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Employer" placeholder="Company name" required error={applyForm.formState.errors.employer?.message} {...applyForm.register('employer', requiredRule('Employer is required'))} />
            <Input label="Job title" placeholder="Your role" required error={applyForm.formState.errors.jobTitle?.message} {...applyForm.register('jobTitle', requiredRule('Job title is required'))} />
            <Input label="Monthly income (₹)" type="number" placeholder="e.g. 150000" required error={applyForm.formState.errors.monthlyIncome?.message} {...applyForm.register('monthlyIncome', numberRule({ label: 'Monthly income', min: 1 }))} />
          </div>
          <Textarea label="Message to the owner" rows={4} required placeholder="Introduce yourself and share anything relevant to your application…" error={applyForm.formState.errors.message?.message} {...applyForm.register('message', { required: 'Please introduce yourself', minLength: { value: 10, message: 'Please add a little more detail' }, validate: (value) => !String(value || '').trim() || 'Please introduce yourself' })} />
          <div className="rounded-xl bg-navy-50 px-3 py-2.5 text-[11px] text-navy-500">
            By applying you agree to share your profile and employment details with the owner and assigned agent. Your application status is visible in your dashboard.
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Submit application</Button>
          </div>
        </form>
      </Modal>

      <Modal open={modal === 'review'} onClose={() => setModal(null)} title="Write a review" description="Share your experience to help other renters and buyers.">
        <form onSubmit={reviewForm.handleSubmit(submitReview)} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <div>
            <label className="label-base">Your rating</label>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => reviewForm.setValue('rating', n)}
                  className="rounded p-0.5"
                  aria-label={`${n} star${n > 1 ? 's' : ''}`}
                >
                  <Star className={cn('h-7 w-7', n <= Number(reviewForm.watch('rating')) ? 'fill-amber-400 text-amber-400' : 'fill-navy-100 text-navy-200')} />
                </button>
              ))}
            </div>
          </div>
          <Input label="Review title" placeholder="Summarise your experience" {...reviewForm.register('title')} />
          <Textarea label="Your review" rows={4} required placeholder="What stood out? What should others know?" error={reviewForm.formState.errors.comment?.message} {...reviewForm.register('comment', { required: 'Please write a short review', minLength: { value: 5, message: 'Please write a little more' } })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Submit review</Button>
          </div>
        </form>
      </Modal>

      <Modal open={modal === 'qr'} onClose={() => setModal(null)} title="Scan to view this listing" description="Share the QR code with someone who wants to see the property.">
        <div className="text-center">
          {qr?.qrCode ? <img src={qr.qrCode} alt="Property QR code" className="mx-auto h-56 w-56 rounded-xl border border-navy-100 p-3" /> : <LoadingScreen label="Generating QR…" />}
          <p className="mt-3 break-all text-[11px] text-navy-400">{qr?.url}</p>
          <Button className="mt-4" variant="outline" icon={Copy} onClick={() => navigator.clipboard?.writeText(qr?.url || window.location.href)}>Copy listing link</Button>
        </div>
      </Modal>
    </div>
  );
}
