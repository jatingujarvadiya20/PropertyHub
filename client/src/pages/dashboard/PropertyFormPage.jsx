import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Building2, ArrowLeft, Save, Send, MapPin, IndianRupee, ImagePlus, X, Star,
  Sparkles, Info, CheckCircle2, UploadCloud, Ruler, BedDouble, Bath, Car, Layers,
  Users,
} from 'lucide-react';
import api, { getErrorMessage, uploadFiles } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Textarea, Card, CardHeader, Alert, Badge,
  LoadingScreen, Checkbox, Toggle, Spinner,
} from '../../components/ui/Primitives';
import {
  AMENITIES, CITIES, STATES_AND_UTS, PROPERTY_TYPES, CATEGORIES, FURNISHING_OPTIONS,
  PG_ROOM_TYPES, PG_GENDERS, PG_FOOD, PG_AUDIENCES,
} from '../../lib/constants';
import { cn, getCover, titleCase, toDateInput } from '../../lib/utils';

const STATES = STATES_AND_UTS;

const DEFAULTS = {
  title: '', description: '', type: 'apartment', category: 'rent',
  price: '', rent: '', deposit: '', maintenanceCharge: '', serviceCharge: '',
  area: '', areaUnit: 'sqft', bedrooms: 2, bathrooms: 2, balconies: 0,
  floorNumber: 0, totalFloors: 0, yearBuilt: '', furnishing: 'semi_furnished', parking: 0,
  petFriendly: false, address: { line1: '', line2: '', city: 'Mumbai', state: 'Maharashtra', zip: '', landmark: '' },
  lat: '', lng: '', availableFrom: toDateInput(new Date()), owner: '',
  pgDetails: {
    roomType: 'single', genderPolicy: 'unisex', food: 'none', idealFor: [],
    totalBeds: 0, availableBeds: 0, stayDuration: 'monthly', houseRules: '',
  },
};

export default function PropertyFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [amenities, setAmenities] = useState([]);
  const [petFriendly, setPetFriendly] = useState(false);
  const [owners, setOwners] = useState([]);
  const [propertyStatus, setPropertyStatus] = useState('');

  const {
    register, handleSubmit, reset, watch, setValue,
    formState: { errors },
  } = useForm({ defaultValues: DEFAULTS });

  const category = watch('category');
  const type = watch('type');

  useEffect(() => {
    if (!['agent', 'superadmin'].includes(user?.role)) return;
    api.get('/users/directory/owners')
      .then((res) => setOwners(res.data.data || []))
      .catch(() => setOwners([]));
  }, [user?.role]);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    api.get(`/properties/${id}`)
      .then((res) => {
        if (!active) return;
        const p = res.data.data.property;
        setPropertyStatus(p.status);
        setAmenities(p.amenities || []);
        setPetFriendly(Boolean(p.petFriendly));
        setImages(p.images || []);
        reset({
          title: p.title || '',
          description: p.description || '',
          type: p.type || 'apartment',
          category: p.category || 'rent',
          price: p.price || '',
          rent: p.rent || '',
          deposit: p.deposit || '',
          maintenanceCharge: p.maintenanceCharge || '',
          serviceCharge: p.serviceCharge || '',
          area: p.area || '',
          areaUnit: p.areaUnit || 'sqft',
          bedrooms: p.bedrooms ?? 0,
          bathrooms: p.bathrooms ?? 0,
          balconies: p.balconies ?? 0,
          floorNumber: p.floorNumber ?? 0,
          totalFloors: p.totalFloors ?? 0,
          yearBuilt: p.yearBuilt || '',
          furnishing: p.furnishing || 'semi_furnished',
          parking: p.parking ?? 0,
          petFriendly: Boolean(p.petFriendly),
          address: {
            line1: p.address?.line1 || '',
            line2: p.address?.line2 || '',
            city: p.address?.city || 'Mumbai',
            state: p.address?.state || 'Maharashtra',
            zip: p.address?.zip || '',
            landmark: p.address?.landmark || '',
          },
          lat: p.location?.coordinates?.[1] ?? '',
          lng: p.location?.coordinates?.[0] ?? '',
          availableFrom: toDateInput(p.availableFrom) || toDateInput(new Date()),
          owner: p.owner?._id || p.owner || '',
          pgDetails: {
            roomType: p.pgDetails?.roomType || 'single',
            genderPolicy: p.pgDetails?.genderPolicy || 'unisex',
            food: p.pgDetails?.food || 'none',
            idealFor: p.pgDetails?.idealFor || [],
            totalBeds: p.pgDetails?.totalBeds || 0,
            availableBeds: p.pgDetails?.availableBeds || 0,
            stayDuration: p.pgDetails?.stayDuration || 'monthly',
            houseRules: p.pgDetails?.houseRules || '',
          },
        });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
    return () => { active = false; };
  }, [id, isEdit, reset]);

  const toggleAmenity = (name) => {
    setAmenities((list) => (list.includes(name) ? list.filter((a) => a !== name) : [...list, name]));
  };

  const onUpload = async (files) => {
    if (!files?.length) return;
    if (images.length + files.length > 20) {
      toast.warning('A listing can have at most 20 images');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files, { folder: 'properties' });
      setImages((list) => [...list, ...uploaded.map((u, i) => ({ url: u.url, publicId: u.publicId, isCover: list.length === 0 && i === 0 }))]);
      toast.success(`${uploaded.length} image(s) uploaded`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const removeImage = async (img, index) => {
    if (img._id) {
      try {
        await api.delete(`/properties/${id}/images/${img._id}`);
      } catch (err) {
        toast.error(getErrorMessage(err));
        return;
      }
    }
    setImages((list) => list.filter((_, i) => i !== index));
  };

  const makeCover = (index) => {
    setImages((list) => list.map((img, i) => ({ ...img, isCover: i === index })));
  };

  const buildPayload = (values, saveAsDraft = false) => {
    const body = {
      title: values.title.trim(),
      description: values.description.trim(),
      type: values.type,
      category: values.category,
      price: Number(values.price) || 0,
      rent: Number(values.rent) || 0,
      deposit: Number(values.deposit) || 0,
      maintenanceCharge: Number(values.maintenanceCharge) || 0,
      serviceCharge: Number(values.serviceCharge) || 0,
      area: Number(values.area),
      areaUnit: values.areaUnit,
      bedrooms: Number(values.bedrooms) || 0,
      bathrooms: Number(values.bathrooms) || 0,
      balconies: Number(values.balconies) || 0,
      floorNumber: Number(values.floorNumber) || 0,
      totalFloors: Number(values.totalFloors) || 0,
      furnishing: values.furnishing,
      parking: Number(values.parking) || 0,
      petFriendly,
      amenities,
      address: {
        line1: values.address.line1.trim(),
        line2: values.address.line2?.trim() || undefined,
        city: values.address.city.trim(),
        state: values.address.state.trim(),
        country: 'India',
        zip: values.address.zip?.trim() || undefined,
        landmark: values.address.landmark?.trim() || undefined,
      },
      images: images.map((img, i) => ({ url: img.url, publicId: img.publicId, isCover: i === 0 || img.isCover })),
      availableFrom: values.availableFrom || undefined,
      saveAsDraft,
    };
    if (values.type === 'pg') {
      body.pgDetails = {
        roomType: values.pgDetails?.roomType || 'single',
        genderPolicy: values.pgDetails?.genderPolicy || 'unisex',
        food: values.pgDetails?.food || 'none',
        idealFor: values.pgDetails?.idealFor || [],
        totalBeds: Number(values.pgDetails?.totalBeds) || 0,
        availableBeds: Number(values.pgDetails?.availableBeds) || 0,
        stayDuration: values.pgDetails?.stayDuration || 'monthly',
        houseRules: values.pgDetails?.houseRules?.trim() || undefined,
      };
    }
    if (values.yearBuilt) body.yearBuilt = Number(values.yearBuilt);
    if (values.lat !== '' && values.lng !== '') {
      body.location = { type: 'Point', coordinates: [Number(values.lng), Number(values.lat)] };
    }
    if (values.owner) body.owner = values.owner;
    return body;
  };

  const submit = async (values, saveAsDraft) => {
    setError('');
    if (!images.length) {
      setError('Add at least one photo so customers and buyers can see the property.');
      return;
    }
    if (values.category !== 'sale' && !Number(values.rent)) {
      setError('Monthly rent is required for rental and commercial listings.');
      return;
    }
    if (values.category === 'sale' && !Number(values.price)) {
      setError('Sale price is required for sale listings.');
      return;
    }
    if (['agent', 'superadmin'].includes(user?.role) && !values.owner && user?.role === 'agent') {
      setError('Select the property owner for this listing.');
      return;
    }
    setSaving(saveAsDraft ? 'draft' : 'publish');
    try {
      const payload = buildPayload(values, saveAsDraft);
      const res = isEdit ? await api.put(`/properties/${id}`, payload) : await api.post('/properties', payload);
      toast.success(res.data.message);
      navigate('/dashboard/properties');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving('');
    }
  };

  if (loading) return <LoadingScreen label="Loading listing…" />;

  const isAdmin = user?.role === 'superadmin';

  return (
    <div>
      <PageHeader
        breadcrumb={<Button to="/dashboard/properties" variant="ghost" size="xs" icon={ArrowLeft}>Back to properties</Button>}
        title={isEdit ? 'Edit listing' : 'Add a property'}
        description={
          isEdit
            ? `Update the details for this listing${propertyStatus ? ` · currently ${propertyStatus}` : ''}. Changes may require re-approval.`
            : 'Publish a verified listing with photos, pricing and location details. New listings are reviewed by an admin before going live.'
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleSubmit((v) => submit(v, true))} loading={saving === 'draft'} disabled={Boolean(saving)}>
              Save draft
            </Button>
            <Button size="sm" icon={Send} onClick={handleSubmit((v) => submit(v, false))} loading={saving === 'publish'} disabled={Boolean(saving)}>
              {isAdmin ? 'Publish listing' : isEdit ? 'Save & resubmit' : 'Submit for approval'}
            </Button>
          </>
        }
      />

      {error && <Alert tone="error" title="Please fix this" className="mb-4">{error}</Alert>}
      {!isAdmin && (
        <Alert tone="info" icon={Info} className="mb-4">
          Listings submitted by owners and agents go through moderation. You can save a draft and publish it later from “My properties”.
        </Alert>
      )}

      <form onSubmit={handleSubmit((v) => submit(v, false))} className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Property basics" subtitle="What are you listing and how should it be described?" icon={Building2} />
            <div className="space-y-4 p-4">
              <Input label="Listing title" required placeholder="e.g. Sunlit 3BHK with sea-facing balcony in Bandra West" error={errors.title?.message} {...register('title', { required: 'Title is required', minLength: { value: 5, message: 'At least 5 characters' } })} />
              <Textarea
                label="Description"
                required
                rows={5}
                placeholder="Describe the layout, natural light, neighbourhood, recent renovations and what makes this home special."
                error={errors.description?.message}
                {...register('description', { required: 'Description is required', minLength: { value: 20, message: 'Please write at least 20 characters' } })}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Listing type" required options={CATEGORIES} error={errors.category?.message} {...register('category', { required: true })} />
                <Select label="Property type" required options={PROPERTY_TYPES} error={errors.type?.message} {...register('type', { required: true })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Built-up area" required type="number" min="1" placeholder="e.g. 1250" icon={Ruler} error={errors.area?.message} {...register('area', { required: 'Area is required', min: { value: 1, message: 'Enter a valid area' } })} />
                <Select label="Area unit" options={[{ value: 'sqft', label: 'Square feet' }, { value: 'sqm', label: 'Square metres' }, { value: 'sqyd', label: 'Square yards' }]} {...register('areaUnit')} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Pricing" subtitle="Set the amount customers or buyers will see." icon={IndianRupee} />
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {category === 'sale' ? (
                <Input label="Sale price (₹)" required type="number" min="0" placeholder="e.g. 18500000" icon={IndianRupee} error={errors.price?.message} {...register('price', { required: category === 'sale' ? 'Sale price is required' : false })} />
              ) : (
                <Input label="Monthly rent (₹)" required type="number" min="0" placeholder="e.g. 65000" icon={IndianRupee} error={errors.rent?.message} {...register('rent', { required: category !== 'sale' ? 'Monthly rent is required' : false })} />
              )}
              <Input label="Security deposit (₹)" type="number" min="0" placeholder="e.g. 130000" icon={IndianRupee} {...register('deposit')} />
              <Input label="Maintenance charge (₹/month)" type="number" min="0" placeholder="e.g. 4500" {...register('maintenanceCharge')} />
              <Input label="Service charge (₹, one-time)" type="number" min="0" placeholder="e.g. 2500" {...register('serviceCharge')} />
              <div className="sm:col-span-2 rounded-xl bg-navy-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-navy-500">
                {category === 'sale'
                  ? 'Sale listings display the total price. Deposit and rent fields are ignored for sale properties.'
                  : 'Rent is charged monthly. A typical deposit is one to three months of rent; you can change it later from the lease terms.'}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Property details" subtitle="Help renters filter and compare accurately." icon={Layers} />
            <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="Bedrooms" type="number" min="0" max="50" icon={BedDouble} {...register('bedrooms')} />
              <Input label="Bathrooms" type="number" min="0" max="50" icon={Bath} {...register('bathrooms')} />
              <Input label="Balconies" type="number" min="0" max="20" {...register('balconies')} />
              <Input label="Floor number" type="number" min="-5" max="200" {...register('floorNumber')} />
              <Input label="Total floors" type="number" min="0" max="200" {...register('totalFloors')} />
              <Input label="Parking spaces" type="number" min="0" max="50" icon={Car} {...register('parking')} />
              <Select label="Furnishing" options={FURNISHING_OPTIONS} {...register('furnishing')} />
              <Input label="Year built" type="number" min="1800" max="2100" placeholder="e.g. 2018" {...register('yearBuilt')} />
              <Input label="Available from" type="date" {...register('availableFrom')} />
            </div>
            <div className="border-t border-navy-100 p-4">
              <Toggle checked={petFriendly} onChange={setPetFriendly} label="Pet friendly" description="Customers with pets can filter for this listing." />
            </div>
          </Card>

          {type === 'pg' && (
            <Card>
              <CardHeader title="PG details" subtitle="These fields power the nationwide PG search and matching." icon={Users} />
              <div className="space-y-4 p-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Select label="Room type" options={PG_ROOM_TYPES} {...register('pgDetails.roomType')} />
                  <Select label="Occupancy" options={PG_GENDERS} {...register('pgDetails.genderPolicy')} />
                  <Select label="Food" options={PG_FOOD} {...register('pgDetails.food')} />
                  <Input label="Total beds" type="number" min="0" {...register('pgDetails.totalBeds')} />
                  <Input label="Available beds" type="number" min="0" {...register('pgDetails.availableBeds')} />
                  <Select
                    label="Stay duration"
                    options={['monthly', 'quarterly', 'yearly', 'flexible'].map((v) => ({ value: v, label: titleCase(v) }))}
                    {...register('pgDetails.stayDuration')}
                  />
                </div>
                <div>
                  <p className="label-base">Ideal for</p>
                  <div className="flex flex-wrap gap-4">
                    {PG_AUDIENCES.map((a) => (
                      <Checkbox key={a.value} label={a.label} value={a.value} {...register('pgDetails.idealFor')} />
                    ))}
                  </div>
                </div>
                <Textarea
                  label="House rules"
                  rows={3}
                  placeholder="Curfew, visitors, notice period, deposit refund policy…"
                  {...register('pgDetails.houseRules')}
                />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Amenities" subtitle={`${amenities.length} selected · these power marketplace filters.`} icon={CheckCircle2} />
            <div className="flex flex-wrap gap-1.5 p-4">
              {AMENITIES.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAmenity(a)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                    amenities.includes(a)
                      ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                      : 'border-navy-200 bg-white text-navy-600 hover:border-brand-300 hover:text-brand-700'
                  )}
                >
                  {a}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Photos" subtitle="The first photo is used as the cover image. Up to 20 images." icon={ImagePlus} />
            <div className="p-4">
              <label className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition',
                uploading ? 'border-brand-300 bg-brand-50/50' : 'border-navy-200 hover:border-brand-400 hover:bg-brand-50/40'
              )}>
                <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => onUpload(e.target.files)} disabled={uploading} />
                {uploading ? <Spinner /> : <UploadCloud className="h-8 w-8 text-brand-500" />}
                <span className="text-sm font-semibold text-navy-800">{uploading ? 'Uploading…' : 'Click to upload photos'}</span>
                <span className="text-[11px] text-navy-500">JPG, PNG or WebP · up to 10 at a time</span>
              </label>

              {images.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {images.map((img, i) => (
                    <div key={img._id || img.url} className="group relative overflow-hidden rounded-xl border border-navy-100 bg-navy-50">
                      <img src={img.url} alt={`Property photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
                      {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-brand-600 px-1.5 py-0.5 text-[9px] font-bold text-white">COVER</span>}
                      <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-navy-950/80 to-transparent p-1.5 opacity-100 transition focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                        <button type="button" onClick={() => makeCover(i)} className="rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-bold text-navy-800 hover:bg-white" title="Use as cover">
                          <Star className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => removeImage(img, i)} className="rounded bg-rose-500/90 px-1.5 py-0.5 text-white hover:bg-rose-600" title="Remove photo">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Location" subtitle="Accurate addresses get more qualified leads." icon={MapPin} />
            <div className="space-y-4 p-4">
              <Input label="Address line 1" required placeholder="Building, street, area" error={errors.address?.line1?.message} {...register('address.line1', { required: 'Address is required', minLength: { value: 3, message: 'Too short' } })} />
              <Input label="Address line 2" placeholder="Apartment / landmark (optional)" {...register('address.line2')} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="City" required options={CITIES.map((c) => ({ value: c, label: c }))} error={errors.address?.city?.message} {...register('address.city', { required: 'City is required' })} />
                <Select label="State" required options={STATES.map((s) => ({ value: s, label: s }))} error={errors.address?.state?.message} {...register('address.state', { required: 'State is required' })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="PIN code" placeholder="400050" {...register('address.zip')} />
                <Input label="Landmark" placeholder="Near…" {...register('address.landmark')} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Latitude" type="number" step="any" placeholder="19.0760" {...register('lat')} />
                <Input label="Longitude" type="number" step="any" placeholder="72.8777" {...register('lng')} />
              </div>
              <p className="text-[11px] leading-relaxed text-navy-400">
                Optional coordinates improve map placement. Leave blank to use the city centre.
              </p>
            </div>
          </Card>

          {['agent', 'superadmin'].includes(user?.role) && (
            <Card>
              <CardHeader title="Ownership" subtitle={user?.role === 'agent' ? 'Every agent listing must be linked to an approved owner.' : 'Optionally list on behalf of an owner.'} icon={Building2} />
              <div className="space-y-3 p-4">
                <Select
                  label={user?.role === 'agent' ? 'Property owner' : 'Owner (optional)'}
                  required={user?.role === 'agent'}
                  placeholder={owners.length ? 'Select an owner' : 'No approved owners found'}
                  options={owners.map((o) => ({ value: o._id, label: `${o.name} · ${o.email}` }))}
                  error={errors.owner?.message}
                  {...register('owner', { required: user?.role === 'agent' ? 'Select the property owner' : false })}
                />
                {user?.role === 'agent' && <p className="text-[11px] text-navy-500">Brokerage is separately agreed with the parties and paid only after a completed purchase. PropertyHub deducts nothing.</p>}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Publishing checklist" subtitle="Everything a moderator looks for." icon={Sparkles} />
            <div className="space-y-2.5 p-4 text-xs">
              {[
                { ok: images.length > 0, label: 'At least one clear cover photo' },
                { ok: (watch('description') || '').length >= 20, label: 'Description with 20+ characters' },
                { ok: Number(watch('area')) > 0, label: 'Built-up area specified' },
                { ok: (watch('address.line1') || '').length >= 3, label: 'Full street address' },
                { ok: category === 'sale' ? Number(watch('price')) > 0 : Number(watch('rent')) > 0, label: category === 'sale' ? 'Sale price set' : 'Monthly rent set' },
                { ok: amenities.length >= 3, label: 'Three or more amenities' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <span className={cn('grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold', item.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-navy-100 text-navy-400')}>
                    {item.ok ? '✓' : '•'}
                  </span>
                  <span className={item.ok ? 'text-navy-700' : 'text-navy-400'}>{item.label}</span>
                </div>
              ))}
            </div>
          </Card>

          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" icon={Send} loading={saving === 'publish'} disabled={Boolean(saving)}>
              {isAdmin ? 'Publish listing' : isEdit ? 'Save & resubmit for approval' : 'Submit listing for approval'}
            </Button>
            <Button type="button" variant="outline" onClick={handleSubmit((v) => submit(v, true))} loading={saving === 'draft'} disabled={Boolean(saving)}>
              Save as draft
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
