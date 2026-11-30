'use strict';

const Review = require('../models/Review');
const Property = require('../models/Property');
const Rental = require('../models/Rental');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');
const { notifyUser, emitStatsUpdated } = require('../utils/notify');
const audit = require('../utils/audit');

async function recalcRating(propertyId) {
  const stats = await Review.aggregate([
    { $match: { property: new (require('mongoose').Types.ObjectId)(String(propertyId)), status: 'approved' } },
    { $group: { _id: '$property', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const avg = stats[0]?.avg || 0;
  await Property.findByIdAndUpdate(propertyId, { rating: Math.round(avg * 10) / 10, reviewCount: stats[0]?.count || 0 });
}

/** POST /api/reviews */
const create = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.body.property);
  if (!property) throw ApiError.notFound('Property not found');
  const rental = await Rental.findOne({ property: property._id, tenant: req.user._id });
  const existing = await Review.findOne({ property: property._id, user: req.user._id });
  if (existing) throw ApiError.conflict('You have already reviewed this property');

  const review = await Review.create({
    property: property._id,
    user: req.user._id,
    rental: rental?._id,
    rating: req.body.rating,
    title: req.body.title,
    comment: req.body.comment,
    isVerifiedTenant: Boolean(rental),
    status: rental ? 'approved' : 'pending',
  });
  if (rental) await recalcRating(property._id);
  emitStatsUpdated('rating');
  await notifyUser(property.owner, {
    type: 'property',
    title: 'New review received',
    message: `${req.user.name} rated ${property.title} ${req.body.rating}/5.`,
    link: `/properties/${property.slug}`,
  });
  res.status(201).json({
    success: true,
    message: rental ? 'Review published. Thank you!' : 'Review submitted for moderation.',
    data: review,
  });
});

/** GET /api/reviews/property/:propertyId */
const byProperty = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 10 });
  const filter = { property: req.params.propertyId, status: 'approved' };
  const [data, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name avatar'),
    Review.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** GET /api/reviews/mine */
const mine = asyncHandler(async (req, res) => {
  const data = await Review.find({ user: req.user._id }).sort({ createdAt: -1 }).populate('property', 'title slug images');
  res.json({ success: true, data });
});

/** GET /api/reviews/admin */
const adminList = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [data, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name email').populate('property', 'title slug'),
    Review.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** PATCH /api/reviews/:id/moderate */
const moderate = asyncHandler(async (req, res) => {
  if (!['approved', 'rejected'].includes(req.body.status)) throw ApiError.badRequest('Invalid moderation status');
  const review = await Review.findById(req.params.id);
  if (!review) throw ApiError.notFound('Review not found');
  review.status = req.body.status;
  review.moderatedBy = req.user._id;
  review.moderationNote = req.body.note;
  await review.save();
  await recalcRating(review.property);
  emitStatsUpdated('rating');
  await notifyUser(review.user, {
    type: 'property',
    title: `Review ${req.body.status}`,
    message: req.body.note || `Your review was ${req.body.status} by moderation.`,
    link: '/dashboard/profile',
  });
  await audit(req, { action: `review.${req.body.status}`, entity: 'Review', entityId: review._id, description: req.body.note });
  res.json({ success: true, message: `Review ${req.body.status}`, data: review });
});

module.exports = { create, byProperty, mine, adminList, moderate };
