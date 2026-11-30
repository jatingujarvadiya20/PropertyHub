'use strict';

const Property = require('../models/Property');
const Favorite = require('../models/Favorite');
const Review = require('../models/Review');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');
const { propertyId: makePropertyId } = require('../utils/ids');
const { slugify } = require('../utils/slug');
const { propertyQR } = require('../services/qr');
const { notifyUser, emitStatsUpdated } = require('../utils/notify');
const { uploadBuffer, deleteFile } = require('../services/storage');
const googlePlaces = require('../services/googlePlaces');
const audit = require('../utils/audit');
const logger = require('../utils/logger');

const OWNER_FIELDS = 'name email phone avatar company role approvalStatus';
const num = (v) => (v === undefined || v === '' || v === null ? undefined : Number(v));

/* Homepage picks one strong listing from each property group so the section
 * always shows a mix instead of only the newest (often PG) listings. */
const HOME_FEATURED_GROUPS = [
  ['apartment'],
  ['villa'],
  ['house', 'bungalow'],
  ['plot'],
  ['office', 'commercial'],
  ['pg'],
];
const HOME_FEATURED_LIMIT = 6;

async function pickHomeFeatured(base, populate, limit = HOME_FEATURED_LIMIT) {
  const groups = await Promise.all(
    HOME_FEATURED_GROUPS.map((types) =>
      populate(
        Property.find({ ...base, type: { $in: types } })
          .sort({ featured: -1, views: -1, createdAt: -1 })
          .limit(1),
      ),
    ),
  );

  const picked = [];
  const seen = new Set();
  for (const group of groups) {
    const property = group[0];
    if (property && !seen.has(String(property._id))) {
      picked.push(property);
      seen.add(String(property._id));
    }
  }

  if (picked.length < limit) {
    const ids = [...seen];
    const extra = await populate(
      Property.find({ ...base, ...(ids.length ? { _id: { $nin: ids } } : {}) })
        .sort({ featured: -1, views: -1, createdAt: -1 })
        .limit(limit - picked.length),
    );
    picked.push(...extra);
  }

  return picked.slice(0, limit);
}

function canManage(property, user) {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  return [property.owner, property.agent, property.createdBy].some((id) => id && String(id._id || id) === String(user._id));
}

function buildFilters(query, { publicOnly = false, user = null } = {}) {
  const filter = {};
  if (publicOnly) filter.status = 'approved';
  else if (query.status) filter.status = query.status;
  else if (user && user.role !== 'superadmin') filter.status = { $ne: 'archived' };

  const category = String(query.category || '').trim().toLowerCase();
  if (query.type) filter.type = query.type;
  if (category === 'pg') {
    filter.type = 'pg';
  } else if (category === 'rent') {
    filter.category = 'rent';
    filter.type = query.type && query.type !== 'pg' ? query.type : { $ne: 'pg' };
  } else if (category) {
    filter.category = category;
  }
  if (query.availability) filter.availability = query.availability;
  if (query.city) filter['address.city'] = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
  if (query.state) filter['address.state'] = new RegExp(`^${escapeRegex(query.state)}$`, 'i');
  if (query.roomType) filter['pgDetails.roomType'] = query.roomType;
  if (query.gender) filter['pgDetails.genderPolicy'] = query.gender;
  if (query.food) filter['pgDetails.food'] = query.food;
  if (query.idealFor) filter['pgDetails.idealFor'] = query.idealFor;
  if (query.owner) filter.owner = query.owner;
  if (query.agent) filter.agent = query.agent;
  if (query.featured === 'true') filter.featured = true;
  if (query.trending === 'true') filter.trending = true;

  const bedrooms = num(query.bedrooms);
  if (bedrooms) filter.bedrooms = { $gte: bedrooms };
  const bathrooms = num(query.bathrooms);
  if (bathrooms) filter.bathrooms = { $gte: bathrooms };
  if (query.furnishing) filter.furnishing = query.furnishing;
  if (query.petFriendly === 'true') filter.petFriendly = true;

  if (query.amenities) {
    const list = String(query.amenities).split(',').map((a) => a.trim()).filter(Boolean);
    if (list.length) filter.amenities = { $all: list };
  }

  const minPrice = num(query.minPrice);
  const maxPrice = num(query.maxPrice);
  if (minPrice !== undefined || maxPrice !== undefined) {
    const range = {};
    if (minPrice !== undefined) range.$gte = minPrice;
    if (maxPrice !== undefined) range.$lte = maxPrice;
    if (category === 'rent' || category === 'pg') filter.rent = range;
    else if (category === 'sale') filter.price = range;
    else filter.$or = [{ price: range }, { rent: range }];
  }

  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    const searchOr = [{ title: rx }, { description: rx }, { 'address.city': rx }, { 'address.line1': rx }, { propertyId: rx }];
    if (filter.$or) filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
    else filter.$or = searchOr;
  }

  if (query.bounds) {
    const [swLat, swLng, neLat, neLng] = String(query.bounds).split(',').map(Number);
    if ([swLat, swLng, neLat, neLng].every((n) => Number.isFinite(n))) {
      filter.location = {
        $geoWithin: {
          $box: [
            [swLng, swLat],
            [neLng, neLat],
          ],
        },
      };
    }
  }

  if (query.lat && query.lng && query.radius) {
    const radiusKm = Number(query.radius);
    if (Number.isFinite(radiusKm) && radiusKm > 0) {
      filter.location = {
        $geoWithin: {
          $centerSphere: [[Number(query.lng), Number(query.lat)], radiusKm / 6371],
        },
      };
    }
  }

  return filter;
}

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1, rent: 1 },
  price_desc: { price: -1, rent: -1 },
  area_desc: { area: -1 },
  popular: { views: -1, inquiriesCount: -1 },
  rating: { rating: -1 },
};

/** GET /api/properties */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const publicOnly = req.query.scope !== 'manage' || !req.user || !['superadmin', 'owner', 'agent'].includes(req.user.role);
  const filter = buildFilters(req.query, { publicOnly, user: req.user });
  const sort = SORTS[req.query.sort] || SORTS.newest;

  const [items, total] = await Promise.all([
    Property.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('owner', OWNER_FIELDS)
      .populate('agent', OWNER_FIELDS)
      .lean({ virtuals: true }),
    Property.countDocuments(filter),
  ]);

  let favoriteIds = new Set();
  if (req.user && items.length) {
    const favs = await Favorite.find({ user: req.user._id, property: { $in: items.map((i) => i._id) } }).select('property').lean();
    favoriteIds = new Set(favs.map((f) => String(f.property)));
  }

  const data = items.map((p) => ({
    ...p,
    coverImage: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url || '',
    isFavorite: favoriteIds.has(String(p._id)),
  }));

  res.json({ success: true, data, meta: paginationMeta(total, page, limit), filters: req.query });
});

/** GET /api/properties/highlights */
const highlights = asyncHandler(async (req, res) => {
  const base = { status: 'approved', availability: { $in: ['available', 'occupied'] } };
  const homeBase = { ...base, availability: 'available' };
  const populate = (q) => q.populate('owner', 'name avatar').populate('agent', 'name avatar').lean({ virtuals: true });
  const [featured, trending, recent, total, cities, activeRentals, ratingRows] = await Promise.all([
    pickHomeFeatured(homeBase, populate),
    populate(Property.find({ ...base, trending: true }).sort({ views: -1 }).limit(6)),
    populate(Property.find(base).sort({ createdAt: -1 }).limit(8)),
    Property.countDocuments({ status: 'approved' }),
    Property.distinct('address.city', { status: 'approved' }),
    require('../models/Rental').countDocuments({ status: 'active' }),
    Review.aggregate([
      { $match: { status: 'approved' } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),
  ]);
  const clean = (arr) => arr.map((p) => ({ ...p, coverImage: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url || '' }));
  res.json({
    success: true,
    data: {
      featured: clean(featured),
      trending: clean(trending),
      recent: clean(recent),
      stats: {
        properties: total,
        cities: cities.length,
        activeRentals,
        rating: ratingRows[0]?.avg ? Math.round(ratingRows[0].avg * 10) / 10 : 0,
        reviews: ratingRows[0]?.count || 0,
        cityNames: cities.slice(0, 12),
      },
    },
  });
});

/** GET /api/properties/google/status (super admin) */
const googleImportStatus = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await googlePlaces.status() });
});

/** PATCH /api/properties/google/toggle (super admin) */
const googleImportToggle = asyncHandler(async (req, res) => {
  const enabled = await googlePlaces.setRuntimeEnabled(req.body.enabled, req.user._id);
  await audit(req, {
    action: 'property.google_import_toggle',
    entity: 'SystemSetting',
    description: `Google importer turned ${enabled ? 'On' : 'Off'}`,
  });
  res.json({
    success: true,
    message: `Google importer turned ${enabled ? 'On' : 'Off'}`,
    data: await googlePlaces.status(),
  });
});

/** POST /api/properties/google/import (super admin) */
const importGoogle = asyncHandler(async (req, res) => {
  const { query, city, state, type, category, limit, publish } = req.body;
  let places;
  try {
    places = await googlePlaces.searchProperties({ query, city, state, type, category, limit });
  } catch (err) {
    throw ApiError.badRequest(err?.message || 'Google Places search failed');
  }

  const created = [];
  const skipped = [];
  for (const item of places) {
    const existing = await Property.findOne({ 'source.placeId': item.placeId }).select('_id slug title').lean();
    if (existing) {
      skipped.push({ title: item.title, reason: 'Already imported', slug: existing.slug });
      continue;
    }

    const baseSlug = slugify(item.title) || 'google-place';
    let slug = baseSlug;
    let suffix = 1;
    while (await Property.exists({ slug })) slug = `${baseSlug}-${suffix++}`;

    const isPublished = publish !== false;
    const property = await Property.create({
      ...item,
      slug,
      propertyId: makePropertyId(),
      owner: req.user._id,
      createdBy: req.user._id,
      status: isPublished ? 'approved' : 'draft',
      rating: 0,
      reviewCount: 0,
      views: 0,
      inquiriesCount: 0,
      availableFrom: new Date(),
      approvedBy: isPublished ? req.user._id : undefined,
      approvedAt: isPublished ? new Date() : undefined,
      commissionRate: 2,
      history: [{ action: 'created', note: 'Imported from Google Places', by: req.user._id }],
    });

    try {
      property.qrCode = await propertyQR(property);
      await property.save({ validateBeforeSave: false });
    } catch (err) {
      logger.warn('QR generation failed for imported property', err.message);
    }

    created.push({
      _id: property._id,
      title: property.title,
      slug: property.slug,
      city: property.address.city,
      state: property.address.state,
      type: property.type,
      category: property.category,
      status: property.status,
      placeId: property.source.placeId,
      url: property.source.url,
    });
  }

  if (created.length) {
    await audit(req, { action: 'property.google_import', entity: 'Property', description: `Imported ${created.length} Google Places listings` });
    emitStatsUpdated('property');
  }

  res.status(201).json({
    success: true,
    message: created.length ? `Imported ${created.length} Google place${created.length === 1 ? '' : 's'}` : 'No new listings were imported',
    data: {
      searched: places.length,
      created,
      skipped,
      source: await googlePlaces.status(),
      note: 'Google provides place details and photos, not verified rent or availability. Imported listings are labelled and priced on request.',
    },
  });
});

/** GET /api/properties/mine */
const mine = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter =
    req.user.role === 'superadmin'
      ? {}
      : req.user.role === 'agent'
        ? { $or: [{ agent: req.user._id }, { createdBy: req.user._id }] }
        : { $or: [{ owner: req.user._id }, { createdBy: req.user._id }] };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.title = rx;
  }
  const [data, total] = await Promise.all([
    Property.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('owner', OWNER_FIELDS).populate('agent', OWNER_FIELDS).lean({ virtuals: true }),
    Property.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: data.map((p) => ({ ...p, coverImage: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url || '' })),
    meta: paginationMeta(total, page, limit),
  });
});

/** GET /api/properties/lease-options – every leasable property, not just the newest page. */
const leaseOptions = asyncHandler(async (req, res) => {
  const filter = {
    status: { $ne: 'archived' },
    availability: { $ne: 'occupied' },
  };
  if (req.user.role === 'agent') {
    filter.$or = [{ agent: req.user._id }, { createdBy: req.user._id }];
  } else if (req.user.role !== 'superadmin') {
    filter.$or = [{ owner: req.user._id }, { createdBy: req.user._id }];
  }
  const properties = await Property.find(filter)
    .select('title type rent deposit availability status address')
    .sort({ type: 1, title: 1 })
    .lean();
  res.json({
    success: true,
    data: properties.map((p) => ({ ...p, city: p.address?.city || '' })),
  });
});

/** GET /api/properties/map */
const mapMarkers = asyncHandler(async (req, res) => {
  const filter = buildFilters({ ...req.query, limit: undefined }, { publicOnly: true });
  const items = await Property.find(filter)
    .select('propertyId title slug price rent category type images address location bedrooms bathrooms area')
    .limit(500)
    .lean();
  res.json({
    success: true,
    data: items.map((p) => ({
      id: p._id,
      propertyId: p.propertyId,
      title: p.title,
      slug: p.slug,
      price: p.price,
      rent: p.rent,
      category: p.category,
      type: p.type,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      area: p.area,
      city: p.address?.city,
      image: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url,
      coordinates: p.location?.coordinates || [72.8777, 19.076],
    })),
  });
});

/** GET /api/properties/:idOrSlug */
const getOne = asyncHandler(async (req, res) => {
  const { idOrSlug } = req.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
  const query = isObjectId ? { _id: idOrSlug } : { slug: idOrSlug };
  const property = await Property.findOne(query)
    .populate('owner', `${OWNER_FIELDS} createdAt bio`)
    .populate('agent', `${OWNER_FIELDS} bio experienceYears commissionRate`)
    .populate('approvedBy', 'name');
  if (!property) throw ApiError.notFound('Property not found');

  const privileged = canManage(property, req.user) || req.user?.role === 'superadmin';
  if (property.status !== 'approved' && !privileged) throw ApiError.notFound('Property not found');

  if (!privileged) {
    property.views += 1;
    await property.save({ validateBeforeSave: false });
  }

  const [reviews, similar, favorite] = await Promise.all([
    Review.find({ property: property._id, status: 'approved' }).populate('user', 'name avatar').sort({ createdAt: -1 }).limit(8).lean(),
    Property.find({
      _id: { $ne: property._id },
      status: 'approved',
      category: property.category,
      type: property.type,
      $or: [{ 'address.city': property.address.city }, { bedrooms: property.bedrooms }],
    })
      .limit(4)
      .select('title slug propertyId images price rent category type bedrooms bathrooms area address.city')
      .lean(),
    req.user ? Favorite.exists({ user: req.user._id, property: property._id }) : null,
  ]);

  res.json({
    success: true,
    data: {
      property,
      reviews,
      similar: similar.map((p) => ({ ...p, coverImage: p.images?.find((i) => i.isCover)?.url || p.images?.[0]?.url || '' })),
      isFavorite: Boolean(favorite),
      canManage: privileged,
    },
  });
});

/** POST /api/properties */
const create = asyncHandler(async (req, res) => {
  const body = req.body;
  if (req.user.role === 'agent') {
    if (!body.owner) throw ApiError.badRequest('Select the property owner for this listing');
    const owner = await User.findById(body.owner);
    if (!owner || owner.role !== 'owner') throw ApiError.badRequest('Invalid owner selected');
  }
  if (body.owner && req.user.role !== 'superadmin' && String(body.owner) !== String(req.user._id) && req.user.role === 'owner') {
    throw ApiError.forbidden('You can only create listings under your own account');
  }

  const ownerId = body.owner || req.user._id;
  const owner = await User.findById(ownerId);
  if (!owner) throw ApiError.badRequest('Owner account not found');

  const baseSlug = slugify(body.title) || 'property';
  let slug = baseSlug;
  let suffix = 1;
  while (await Property.exists({ slug })) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const isAdmin = req.user.role === 'superadmin';
  const status = isAdmin ? 'approved' : body.saveAsDraft ? 'draft' : 'pending';
  const images = (body.images || []).map((img, i) => ({ ...img, isCover: i === 0 ? true : img.isCover }));

  const property = await Property.create({
    ...body,
    slug,
    propertyId: makePropertyId(),
    owner: ownerId,
    agent: req.user.role === 'agent' ? req.user._id : body.agent || undefined,
    createdBy: req.user._id,
    status,
    images,
    availableFrom: body.availableFrom || new Date(),
    approvedBy: isAdmin ? req.user._id : undefined,
    approvedAt: isAdmin ? new Date() : undefined,
    history: [{ action: 'created', note: `Listing created (${status})`, by: req.user._id }],
  });

  try {
    property.qrCode = await propertyQR(property);
    await property.save({ validateBeforeSave: false });
  } catch (err) {
    logger.warn('QR generation failed', err.message);
  }

  await audit(req, { action: 'property.created', entity: 'Property', entityId: property._id, description: property.title });
  emitStatsUpdated('property');
  if (status === 'pending') {
    const admins = await User.find({ role: 'superadmin', isActive: true }).select('_id');
    await Promise.all(
      admins.map((a) =>
        notifyUser(a._id, {
          type: 'approval',
          title: 'Property awaiting approval',
          message: `${property.title} was submitted by ${req.user.name}.`,
          link: '/dashboard/approvals',
        })
      )
    );
  }
  res.status(201).json({ success: true, message: status === 'draft' ? 'Draft saved' : status === 'pending' ? 'Listing submitted for approval' : 'Property published', data: property });
});

/** PUT /api/properties/:id */
const update = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!canManage(property, req.user)) throw ApiError.forbidden('You can only edit your own listings');

  const body = { ...req.body };
  delete body.status;
  delete body.propertyId;
  delete body.slug;
  delete body.qrCode;
  delete body.views;
  delete body.approvedBy;
  delete body.approvedAt;
  delete body.history;

  if (body.owner && req.user.role !== 'superadmin' && String(body.owner) !== String(property.owner)) {
    throw ApiError.forbidden('Only an administrator can reassign ownership');
  }
  if (body.images) {
    body.images = body.images.map((img, i) => ({ ...img, isCover: i === 0 ? true : Boolean(img.isCover) }));
  }

  Object.assign(property, body);
  if (req.user.role !== 'superadmin' && property.status === 'rejected') property.status = 'pending';
  property.history.push({ action: 'updated', note: 'Listing details updated', by: req.user._id });
  await property.save();
  await audit(req, { action: 'property.updated', entity: 'Property', entityId: property._id, description: property.title });
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Property updated', data: property });
});

/** PATCH /api/properties/:id/status – publish a draft */
const submitForReview = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!canManage(property, req.user)) throw ApiError.forbidden('Not your listing');
  if (['pending', 'approved'].includes(property.status)) throw ApiError.badRequest(`Listing is already ${property.status}`);
  property.status = 'pending';
  property.history.push({ action: 'submitted', note: 'Submitted for approval', by: req.user._id });
  await property.save();
  const admins = await User.find({ role: 'superadmin', isActive: true }).select('_id');
  await Promise.all(admins.map((a) => notifyUser(a._id, { type: 'approval', title: 'Property awaiting approval', message: property.title, link: '/dashboard/approvals' })));
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Listing submitted for approval', data: property });
});

/** PATCH /api/properties/:id/approve (admin) */
const approve = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  property.status = 'approved';
  property.approvedBy = req.user._id;
  property.approvedAt = new Date();
  property.rejectionReason = undefined;
  property.availability = req.body.availability || (property.availability === 'occupied' ? 'occupied' : 'available');
  property.history.push({ action: 'approved', note: req.body.note || 'Approved by admin', by: req.user._id });
  await property.save();
  await notifyUser(property.owner, {
    type: 'approval',
    title: 'Listing approved 🎉',
    message: `${property.title} is now live on PropertyHub.`,
    link: `/properties/${property.slug}`,
  });
  if (property.agent) {
    await notifyUser(property.agent, { type: 'property', title: 'Listing approved', message: property.title, link: `/properties/${property.slug}` });
  }
  await audit(req, { action: 'property.approved', entity: 'Property', entityId: property._id, description: property.title });
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Property approved and published', data: property });
});

/** PATCH /api/properties/:id/reject (admin) */
const reject = asyncHandler(async (req, res) => {
  const reason = (req.body.reason || '').trim();
  if (!reason) throw ApiError.badRequest('A rejection reason is required');
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  property.status = 'rejected';
  property.rejectionReason = reason;
  property.history.push({ action: 'rejected', note: reason, by: req.user._id });
  await property.save();
  await notifyUser(property.owner, {
    type: 'approval',
    title: 'Listing needs changes',
    message: `${property.title}: ${reason}`,
    link: '/dashboard/properties',
  });
  await audit(req, { action: 'property.rejected', entity: 'Property', entityId: property._id, description: reason });
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Property rejected and owner notified', data: property });
});

/** PATCH /api/properties/:id/availability */
const setAvailability = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!canManage(property, req.user)) throw ApiError.forbidden('Not your listing');
  if (!Property.AVAILABILITY.includes(req.body.availability)) throw ApiError.badRequest('Invalid availability');
  property.availability = req.body.availability;
  property.history.push({ action: 'availability', note: `Marked ${req.body.availability}`, by: req.user._id });
  await property.save();
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Availability updated', data: property });
});

/** DELETE /api/properties/:id */
const remove = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!canManage(property, req.user)) throw ApiError.forbidden('Not your listing');
  const activeRental = await require('../models/Rental').exists({ property: property._id, status: { $in: ['active', 'ending'] } });
  if (activeRental) throw ApiError.badRequest('Cannot remove a property with an active lease. Terminate the lease first.');
  property.status = 'archived';
  property.history.push({ action: 'archived', note: 'Listing removed', by: req.user._id });
  await property.save();
  await Favorite.deleteMany({ property: property._id });
  await audit(req, { action: 'property.archived', entity: 'Property', entityId: property._id, description: property.title });
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Listing removed' });
});

/** POST /api/properties/:id/images (multipart) */
const uploadImages = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!canManage(property, req.user)) throw ApiError.forbidden('Not your listing');
  const files = req.files || (req.file ? [req.file] : []);
  if (!files.length) throw ApiError.badRequest('Select at least one image');
  if (property.images.length + files.length > 20) throw ApiError.badRequest('A listing can have at most 20 images');

  const uploaded = [];
  for (const file of files) {
    const result = await uploadBuffer(file.buffer, { folder: 'properties', filename: file.originalname });
    uploaded.push({ url: result.url, publicId: result.publicId, isCover: property.images.length === 0 && uploaded.length === 0 });
  }
  property.images.push(...uploaded);
  await property.save();
  emitStatsUpdated('property');
  res.json({ success: true, message: `${uploaded.length} image(s) uploaded`, data: property.images });
});

/** DELETE /api/properties/:id/images/:imageId */
const removeImage = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!canManage(property, req.user)) throw ApiError.forbidden('Not your listing');
  const image = property.images.id(req.params.imageId);
  if (!image) throw ApiError.notFound('Image not found');
  await deleteFile(image.publicId);
  const wasCover = image.isCover;
  image.deleteOne();
  if (wasCover && property.images.length) property.images[0].isCover = true;
  await property.save();
  emitStatsUpdated('property');
  res.json({ success: true, message: 'Image removed', data: property.images });
});

/** GET /api/properties/:id/qr */
const qr = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw ApiError.notFound('Property not found');
  if (!property.qrCode) {
    property.qrCode = await propertyQR(property);
    await property.save({ validateBeforeSave: false });
  }
  res.json({ success: true, data: { qrCode: property.qrCode, propertyId: property.propertyId, url: `${require('../config/env').clientUrl}/properties/${property.slug}` } });
});

/** GET /api/properties/stats/owner */
const ownerStats = asyncHandler(async (req, res) => {
  const ownerId = req.user.role === 'superadmin' && req.query.owner ? req.query.owner : req.user._id;
  const [total, occupied, available, pending, views] = await Promise.all([
    Property.countDocuments({ owner: ownerId, status: { $ne: 'archived' } }),
    Property.countDocuments({ owner: ownerId, availability: 'occupied' }),
    Property.countDocuments({ owner: ownerId, availability: 'available', status: 'approved' }),
    Property.countDocuments({ owner: ownerId, status: 'pending' }),
    Property.aggregate([{ $match: { owner: new (require('mongoose').Types.ObjectId)(String(ownerId)) } }, { $group: { _id: null, views: { $sum: '$views' } } }]),
  ]);
  res.json({ success: true, data: { total, occupied, available, pending, views: views[0]?.views || 0 } });
});

module.exports = {
  list,
  highlights,
  googleImportStatus,
  googleImportToggle,
  importGoogle,
  mine,
  leaseOptions,
  mapMarkers,
  getOne,
  create,
  update,
  submitForReview,
  approve,
  reject,
  setAvailability,
  remove,
  uploadImages,
  removeImage,
  qr,
  ownerStats,
  canManage,
};
