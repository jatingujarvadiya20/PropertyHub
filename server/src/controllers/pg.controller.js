'use strict';

const Property = require('../models/Property');
const ApiError = require('../utils/ApiError');
const { asyncHandler, escapeRegex } = require('../utils/helpers');
const ai = require('../services/ai');
const pgProvider = require('../services/pgProvider');
const { ALL_CITIES, STATES } = require('../constants/india');
const env = require('../config/env');

const CARD_FIELDS = [
  'title', 'slug', 'propertyId', 'images', 'rent', 'deposit', 'maintenanceCharge', 'category', 'type',
  'area', 'furnishing', 'amenities', 'address.city', 'address.state', 'address.line1', 'availability',
  'rating', 'reviewCount', 'featured', 'pgDetails', 'nearby', 'location',
].join(' ');

const decorate = (p) => ({
  ...p,
  coverImage: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url || '',
  source: 'catalog',
  sourceLabel: 'Demo catalog listing',
  verified: false,
});

const asList = (value) => (Array.isArray(value) ? value : String(value || '').split(',')).map((v) => String(v).trim()).filter(Boolean);

function buildPgQuery(f = {}) {
  const filter = { status: 'approved', type: 'pg' };
  if (f.availability !== 'all') filter.availability = 'available';
  if (f.city) filter['address.city'] = new RegExp(`^${escapeRegex(f.city)}$`, 'i');
  if (f.state) filter['address.state'] = new RegExp(`^${escapeRegex(f.state)}$`, 'i');
  if (f.roomType) filter['pgDetails.roomType'] = f.roomType;
  if (f.genderPolicy || f.gender) filter['pgDetails.genderPolicy'] = f.genderPolicy || f.gender;
  if (f.food) filter['pgDetails.food'] = f.food;
  if (f.idealFor) filter['pgDetails.idealFor'] = { $in: asList(f.idealFor) };
  if (f.furnishing) filter.furnishing = f.furnishing;
  if (f.amenities) {
    const list = asList(f.amenities);
    if (list.length) filter.amenities = { $all: list.map((a) => new RegExp(escapeRegex(a), 'i')) };
  }
  const minRent = Number(f.minRent);
  const maxRent = Number(f.maxRent);
  if (Number.isFinite(minRent) && minRent > 0 || Number.isFinite(maxRent) && maxRent > 0) {
    const range = {};
    if (Number.isFinite(minRent) && minRent > 0) range.$gte = minRent;
    if (Number.isFinite(maxRent) && maxRent > 0) range.$lte = maxRent;
    filter.rent = range;
  }
  const lat = Number(f.lat);
  const lng = Number(f.lng);
  const radiusKm = Number(f.radiusKm ?? f.radius);
  if ([lat, lng, radiusKm].every(Number.isFinite) && radiusKm > 0) {
    filter.location = {
      $geoWithin: {
        $centerSphere: [[lng, lat], radiusKm / 6371],
      },
    };
  }

  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { 'address.city': rx }, { 'address.line1': rx }, { 'pgDetails.houseRules': rx }];
  }
  return filter;
}

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { rent: 1 },
  price_desc: { rent: -1 },
  rating: { rating: -1, reviewCount: -1 },
  popular: { views: -1 },
};

async function runSearch(f = {}) {
  const page = Math.max(1, Number(f.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(f.limit) || 12));
  const filter = buildPgQuery(f);
  const wantLive = ['live', 'all'].includes(String(f.source || '').toLowerCase());
  const tryLive = wantLive || (String(f.source || '').toLowerCase() !== 'catalog' && pgProvider.isEnabled());

  const live = tryLive
    ? await pgProvider.search({
        query: f.q || f.aiQuery || '',
        city: f.city,
        state: f.state,
        lat: f.lat,
        lng: f.lng,
        radiusKm: f.radiusKm,
        filters: { roomType: f.roomType, genderPolicy: f.genderPolicy || f.gender, food: f.food },
      })
    : { ...pgProvider.info(), listings: [], error: null };

  const [total, docs] = await Promise.all([
    Property.countDocuments(filter),
    Property.find(filter).sort(SORTS[f.sort] || SORTS.newest).skip((page - 1) * limit).limit(limit).select(CARD_FIELDS).lean(),
  ]);

  const catalogue = docs.map(decorate);
  const listings = [...live.listings, ...catalogue];
  const cities = [...new Set(catalogue.map((p) => p.address?.city).filter(Boolean))];

  return {
    query: f.q || f.aiQuery || '',
    filters: f,
    provider: pgProvider.info().provider,
    live: { enabled: live.enabled, label: live.label, note: live.note, error: live.error, count: live.listings.length },
    count: listings.length,
    catalogueCount: total,
    cities,
    listings,
    meta: { page, limit, pages: Math.max(1, Math.ceil(total / limit)), total },
  };
}

/** GET /api/pg/filters */
const filters = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    data: {
      states: STATES,
      cities: ALL_CITIES,
      roomTypes: Property.PG_ROOM_TYPES.map((value) => ({ value, label: value === 'dormitory' ? 'Dormitory bed' : `${value[0].toUpperCase()}${value.slice(1)} room` })),
      genderPolicies: Property.PG_GENDER_POLICIES.map((value) => ({ value, label: value === 'coed' ? 'Co-ed' : value[0].toUpperCase() + value.slice(1) })),
      foodOptions: Property.PG_FOOD.map((value) => ({ value, label: value === 'nonveg' ? 'Non-veg' : value === 'both' ? 'Veg + Non-veg' : value === 'none' ? 'No food' : 'Vegetarian' })),
      audiences: Property.PG_AUDIENCES.map((value) => ({ value, label: value === 'worker' ? 'Working professional' : value[0].toUpperCase() + value.slice(1) })),
      furnishings: ['fully_furnished', 'semi_furnished', 'unfurnished'],
      source: pgProvider.info(),
      aiEnabled: Boolean(env.integrations.ai),
    },
  });
});

/** GET /api/pg */
const search = asyncHandler(async (req, res) => {
  const data = await runSearch(req.query);
  res.json({ success: true, data });
});

/** POST /api/pg/ai-search */
const aiSearch = asyncHandler(async (req, res) => {
  const query = String(req.body?.query || req.query.q || '').trim();
  if (query.length < 3) throw ApiError.badRequest('Describe the PG you are looking for');
  const interpreted = await ai.extractPgFilters(query);
  let f = {
    ...Object.fromEntries(Object.entries(req.query || {}).filter(([k]) => !['query', 'q'].includes(k))),
    ...interpreted,
    q: '',
    aiQuery: query,
  };
  delete f.provider;

  let candidate = { ...f };
  let data = await runSearch(candidate);
  // AI can over-constrain a query (for example demanding both "girls" and
  // "mess" in one room). Relax preference filters in priority order so the
  // user still sees nearby alternatives, and report exactly what was relaxed.
  const relaxed = [];
  for (const key of ['food', 'idealFor', 'roomType', 'genderPolicy', 'furnishing', 'amenities']) {
    if (data.count > 0) break;
    if (candidate[key] === undefined || candidate[key] === '' || (Array.isArray(candidate[key]) && !candidate[key].length)) continue;
    delete candidate[key];
    relaxed.push(key);
    data = await runSearch(candidate);
  }
  f = candidate;

  const insight = await ai.pgInsight(query, {
    count: data.count,
    city: f.city || '',
    cities: data.cities,
    roomType: f.roomType || '',
    genderPolicy: f.genderPolicy || '',
    maxRent: f.maxRent,
    relaxed,
    sources: { live: data.live.count, catalog: data.catalogueCount },
  });
  res.json({
    success: true,
    data: {
      ...data,
      interpretation: {
        query,
        filters: interpreted,
        provider: interpreted.provider,
        appliedFilters: f,
        relaxed,
        insight: insight.text,
        insightProvider: insight.provider,
      },
    },
  });
});

module.exports = { filters, search, aiSearch, runSearch };
