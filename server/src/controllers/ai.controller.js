'use strict';

const Property = require('../models/Property');
const Rental = require('../models/Rental');
const Favorite = require('../models/Favorite');
const Inquiry = require('../models/Inquiry');
const ApiError = require('../utils/ApiError');
const { asyncHandler, escapeRegex } = require('../utils/helpers');
const ai = require('../services/ai');
const { applyOverdueStatus } = require('../utils/rent');
const pgController = require('./pg.controller');

const CARD_FIELDS = 'title slug propertyId images price rent deposit category type bedrooms bathrooms area furnishing amenities address.city address.state availability rating reviewCount featured pgDetails';
const decorate = (p) => ({ ...p, coverImage: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url || '' });

function filtersToQuery(f = {}) {
  const filter = { status: 'approved' };
  if (f.city) filter['address.city'] = new RegExp(`^${escapeRegex(f.city)}$`, 'i');
  if (f.category) filter.category = f.category;
  if (f.type) filter.type = f.type;
  if (f.bedrooms) filter.bedrooms = { $gte: Number(f.bedrooms) };
  if (f.bathrooms) filter.bathrooms = { $gte: Number(f.bathrooms) };
  if (f.furnishing) filter.furnishing = f.furnishing;
  if (f.roomType) filter['pgDetails.roomType'] = f.roomType;
  if (f.genderPolicy) filter['pgDetails.genderPolicy'] = f.genderPolicy;
  if (f.food) filter['pgDetails.food'] = f.food;
  if (Array.isArray(f.idealFor) && f.idealFor.length) filter['pgDetails.idealFor'] = { $in: f.idealFor };
  if (Array.isArray(f.amenities) && f.amenities.length) filter.amenities = { $all: f.amenities.map((a) => new RegExp(escapeRegex(a), 'i')) };
  if (f.minRent || f.maxRent) {
    const range = {};
    if (f.minRent) range.$gte = Number(f.minRent);
    if (f.maxRent) range.$lte = Number(f.maxRent);
    filter.rent = range;
  }
  if (f.minPrice || f.maxPrice) {
    const range = f.category === 'sale' ? { ...(filter.price || {}) } : { ...(filter.rent || {}) };
    if (f.minPrice) range.$gte = Number(f.minPrice);
    if (f.maxPrice) range.$lte = Number(f.maxPrice);
    if (f.category === 'sale') filter.price = range;
    else if (f.category === 'rent') filter.rent = range;
    else filter.$or = [{ price: range }, { rent: range }];
  }
  return filter;
}

/** POST /api/ai/search */
const search = asyncHandler(async (req, res) => {
  const query = req.body.query || req.query.q;
  if (!query || query.trim().length < 2) throw ApiError.badRequest('Describe what you are looking for');
  const filters = await ai.extractSearchFilters(query);
  const filter = filtersToQuery(filters);
  const properties = await Property.find(filter).sort({ featured: -1, createdAt: -1 }).limit(12).select(CARD_FIELDS).lean();
  res.json({
    success: true,
    data: {
      query,
      filters,
      provider: filters.provider,
      count: properties.length,
      properties: properties.map(decorate),
      interpretation: `Showing ${properties.length} approved ${filters.category || ''} ${filters.type || 'properties'}${filters.city ? ` in ${filters.city}` : ''}${filters.maxRent || filters.maxPrice ? ` under ₹${Number(filters.maxRent || filters.maxPrice).toLocaleString('en-IN')}` : ''}${filters.roomType ? ` with ${filters.roomType} rooms` : ''}.`,
    },
  });
});

/** POST /api/ai/chat — answers from live MongoDB inventory, not from model memory. */
const chat = asyncHandler(async (req, res) => {
  const message = String(req.body.message || '').trim();
  if (!message) throw ApiError.badRequest('Enter a message');

  const context = { role: req.user?.role || 'visitor', name: req.user?.name };
  const stats = {};
  if (req.user?.role === 'customer') {
    const rental = await Rental.findOne({ tenant: req.user._id, status: { $in: ['active', 'ending'] } });
    if (rental) {
      applyOverdueStatus(rental);
      stats.outstanding = rental.outstanding;
    }
  }
  if (req.user?.role === 'owner') {
    stats.properties = await Property.countDocuments({ owner: req.user._id, status: 'approved' });
    stats.pending = await Property.countDocuments({ owner: req.user._id, status: 'pending' });
  }
  context.stats = stats;

  // Resolve real inventory before calling the language model so its answer is
  // grounded in approved listings actually stored on PropertyHub.
  const parsed = ai.localParseQuery(message);
  const strongFilters = parsed.city || parsed.type || parsed.bedrooms || parsed.maxPrice || parsed.minPrice || parsed.maxRent || parsed.minRent;
  const explicitSearch = /\b(find|show|search|looking for|need a|want a|suggest|recommend|properties|flats?|apartments?|villas?|houses?|bungalows?|plots?|offices?|commercial|shops?|\d+\s*bhk|pg|rooms?)\b/i.test(message);
  const accountHelp = /\b(due|outstanding|deposit|maintenance|repair|leak|list|post|add|schedule|visit|appointment|verify|reset|password)\b/i.test(message) && !explicitSearch;
  const pgIntent = /\bpg\b|paying guest|co-?living|hostel|\brooms?\b/i.test(message) || parsed.type === 'pg';
  const searchIntent = Boolean((strongFilters || explicitSearch) && !accountHelp && !/my (property|properties|rent|payment)/i.test(message));

  let filters = {};
  let properties = [];
  if (searchIntent) {
    if (pgIntent) {
      filters = ai.localParsePgQuery(message);
      const data = await pgController.runSearch({ ...filters, limit: 4, source: 'catalog', sort: 'newest' });
      properties = (data.listings || []).slice(0, 4);
    } else {
      filters = parsed;
      properties = await Property.find(filtersToQuery(filters))
        .sort({ featured: -1, createdAt: -1 })
        .limit(4)
        .select(CARD_FIELDS)
        .lean();
      properties = properties.map(decorate);
    }
  }
  context.listings = properties;
  context.searchIntent = searchIntent;

  const result = await ai.chat({ message, history: req.body.history || [], context });
  res.json({
    success: true,
    data: { ...result, properties, filters, searchIntent, aiEnabled: result.provider !== 'local-fallback' },
  });
});

/** GET /api/ai/recommendations */
const recommendations = asyncHandler(async (req, res) => {
  const favorites = await Favorite.find({ user: req.user._id }).populate('property', 'address.city type category rent price bedrooms').lean();
  const rental = await Rental.findOne({ tenant: req.user._id }).populate('property', 'address.city type rent').lean();

  const cities = new Set();
  const types = new Set();
  const budgets = [];
  favorites.forEach((f) => {
    if (!f.property) return;
    if (f.property.address?.city) cities.add(f.property.address.city);
    if (f.property.type) types.add(f.property.type);
    const price = f.property.category === 'rent' ? f.property.rent : f.property.price;
    if (price) budgets.push(price);
  });
  if (rental?.property) {
    if (rental.property.address?.city) cities.add(rental.property.address.city);
    if (rental.property.rent) budgets.push(rental.property.rent);
  }

  const filter = { status: 'approved', availability: 'available', owner: { $ne: req.user._id } };
  if (cities.size) filter['address.city'] = { $in: [...cities] };
  if (types.size) filter.type = { $in: [...types] };

  let candidates = await Property.find(filter).limit(40).select(CARD_FIELDS).lean();
  if (candidates.length < 3) {
    candidates = await Property.find({ status: 'approved', availability: 'available', owner: { $ne: req.user._id } })
      .sort({ featured: -1, trending: -1, rating: -1 })
      .limit(20)
      .select(CARD_FIELDS)
      .lean();
  }
  const avgBudget = budgets.length ? budgets.reduce((a, b) => a + b, 0) / budgets.length : 0;
  const scored = candidates
    .map((p) => {
      let score = 0;
      const reasons = [];
      if (cities.has(p.address?.city)) { score += 35; reasons.push(`In ${p.address.city}, where you have shown interest`); }
      if (types.has(p.type)) { score += 20; reasons.push(`Matches your preferred ${p.type} type`); }
      if (p.featured) { score += 10; reasons.push('Featured premium listing'); }
      if (p.rating >= 4.5) { score += 8; reasons.push('Highly rated by renters'); }
      const price = p.category === 'rent' ? p.rent : p.price;
      if (avgBudget && price) {
        const diff = Math.abs(price - avgBudget) / avgBudget;
        score += Math.max(0, 25 - diff * 25);
        if (diff < 0.2) reasons.push('Priced close to your budget range');
      }
      return { ...decorate(p), matchScore: Math.round(Math.min(99, score + 25)), matchReasons: reasons.length ? reasons : ['Recommended based on popular listings'] };
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 6);

  res.json({ success: true, data: { recommendations: scored, basis: { cities: [...cities], types: [...types], avgBudget: Math.round(avgBudget) } } });
});

/** POST /api/ai/estimate-rent */
const estimateRent = asyncHandler(async (req, res) => {
  const result = await ai.estimateRent(req.body);
  const comparables = await Property.find({
    status: 'approved',
    category: { $in: ['rent', 'commercial'] },
    'address.city': new RegExp(`^${escapeRegex(req.body.city)}$`, 'i'),
    type: req.body.type,
  })
    .select('title slug rent area bedrooms images address.city')
    .limit(5)
    .lean();
  res.json({ success: true, data: { ...result, comparables: comparables.map(decorate), aiEnabled: ai.isConfigured } });
});

/** POST /api/ai/compare */
const compare = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 4) : [];
  if (ids.length < 2) throw ApiError.badRequest('Select at least two properties to compare');
  const properties = await Property.find({ _id: { $in: ids }, status: 'approved' }).select(CARD_FIELDS).lean();
  if (properties.length < 2) throw ApiError.notFound('Not enough approved properties found');
  const metrics = properties.map((p) => ({
    id: p._id,
    title: p.title,
    pricePerSqft: Math.round((p.price || p.rent) / (p.area || 1)),
    depositMonths: p.rent ? Math.round(((p.deposit || 0) / p.rent) * 10) / 10 : 0,
    valueScore: Math.round(((p.rating || 3.5) * 10 + (p.amenities?.length || 0) * 2 - (p.price || p.rent) / 100000) * 10) / 10,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    area: p.area,
    furnishing: p.furnishing,
  }));
  const narrative = await ai.compareNarrative(properties);
  res.json({ success: true, data: { properties: properties.map(decorate), metrics, narrative, aiEnabled: ai.isConfigured } });
});

/** GET /api/ai/budget */
const budget = asyncHandler(async (req, res) => {
  const max = Number(req.query.budget || 0);
  if (!max) throw ApiError.badRequest('Provide a budget');
  const category = req.query.category || 'rent';
  const filter = { status: 'approved', availability: 'available' };
  filter[category === 'sale' ? 'price' : 'rent'] = { $lte: max, $gt: 0 };
  if (req.query.city) filter['address.city'] = new RegExp(`^${escapeRegex(req.query.city)}$`, 'i');
  if (req.query.bedrooms) filter.bedrooms = { $gte: Number(req.query.bedrooms) };

  const properties = await Property.find(filter).sort({ rating: -1, createdAt: -1 }).limit(8).select(CARD_FIELDS).lean();
  const cities = await Property.aggregate([
    { $match: filter },
    { $group: { _id: '$address.city', count: { $sum: 1 }, avg: { $avg: category === 'sale' ? '$price' : '$rent' } } },
    { $sort: { count: -1 } },
    { $limit: 5 },
  ]);
  res.json({
    success: true,
    data: {
      budget: max,
      category,
      properties: properties.map(decorate),
      suggestedCities: cities.map((c) => ({ city: c._id, listings: c.count, average: Math.round(c.avg) })),
      insight: properties.length
        ? `Found ${properties.length} options within your ₹${max.toLocaleString('en-IN')} budget${req.query.city ? ` in ${req.query.city}` : ''}.`
        : 'No exact matches. Try increasing the budget slightly or exploring nearby cities.',
    },
  });
});

module.exports = { search, chat, recommendations, estimateRent, compare, budget };
