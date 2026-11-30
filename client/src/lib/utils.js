import clsx from 'clsx';

export const cn = (...args) => clsx(args);

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '0';
  return inr.format(Number(value));
}

export function formatINR(value, { compact = false } = {}) {
  const n = Number(value || 0);
  if (compact) {
    if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(n % 10000000 === 0 ? 0 : 2)} Cr`;
    if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)} L`;
    if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  }
  return `₹${inr.format(n)}`;
}

export function formatPrice(property, { compact = true } = {}) {
  if (!property) return '—';
  if (property.priceOnRequest || (!property.rent && !property.price)) return 'Price on request';
  if (property.category === 'rent' || (property.rent && !property.price)) {
    return `${formatINR(property.rent, { compact })}/mo`;
  }
  return formatINR(property.price, { compact });
}

export function formatDate(value, opts = {}) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', ...opts });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatIST(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function timeAgo(value) {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');
}

const AVATAR_COLORS = ['bg-brand-100 text-brand-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700', 'bg-violet-100 text-violet-700', 'bg-cyan-100 text-cyan-700'];
export function avatarColor(seed = '') {
  const sum = seed.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export const titleCase = (str = '') =>
  String(str)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const PROPERTY_TYPE_LABELS = {
  apartment: 'Apartment',
  house: 'House',
  villa: 'Villa',
  bungalow: 'Bungalow',
  plot: 'Plot',
  office: 'Office',
  commercial: 'Commercial',
  pg: 'PG / Co-living',
};

export const STATUS_TONES = {
  approved: 'emerald',
  active: 'emerald',
  paid: 'emerald',
  available: 'emerald',
  completed: 'emerald',
  confirmed: 'emerald',
  verified: 'emerald',
  converted: 'emerald',
  pending: 'amber',
  pending_owner: 'amber',
  pending_tenant: 'amber',
  under_review: 'amber',
  submitted: 'blue',
  assigned: 'blue',
  in_progress: 'blue',
  contacted: 'blue',
  qualified: 'violet',
  occupied: 'violet',
  held: 'violet',
  draft: 'slate',
  new: 'blue',
  rejected: 'rose',
  overdue: 'rose',
  failed: 'rose',
  terminated: 'rose',
  blocked: 'rose',
  urgent: 'rose',
  high: 'orange',
  medium: 'amber',
  low: 'slate',
  refunded: 'cyan',
  partially_refunded: 'cyan',
  ended: 'slate',
  expired: 'slate',
  withdrawn: 'slate',
  closed: 'slate',
  archived: 'slate',
  waived: 'slate',
  none: 'slate',
  not_required: 'slate',
};

export function statusTone(status) {
  return STATUS_TONES[String(status || '').toLowerCase()] || 'slate';
}

/** User-facing labels for internal status keys; keys stay aligned with backend values. */
export const STATUS_LABELS = {
  pending_owner: 'Needs my signature',
  pending_tenant: 'Awaiting customer',
};

export const toneClasses = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  blue: 'bg-brand-50 text-brand-700 ring-brand-600/15',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-600/15',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/15',
  slate: 'bg-navy-50 text-navy-600 ring-navy-500/15',
};

export function daysUntil(date) {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
}

export function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function toDateTimeInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function getCover(property) {
  return property?.coverImage || property?.images?.find((i) => i.isCover)?.url || property?.images?.[0]?.url || '';
}

export function propertyAddress(property) {
  if (!property) return '';
  const a = property.address || {};
  return [a.line1, a.city, a.state, a.zip].filter(Boolean).join(', ');
}

export function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function truncate(str = '', len = 120) {
  return str.length > len ? `${str.slice(0, len).trim()}…` : str;
}
