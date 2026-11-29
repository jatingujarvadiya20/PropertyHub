'use strict';

const Favorite = require('../models/Favorite');
const Property = require('../models/Property');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');

/** GET /api/favorites */
const list = asyncHandler(async (req, res) => {
  const favorites = await Favorite.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate({
      path: 'property',
      match: { status: { $ne: 'archived' } },
      select: 'title slug propertyId images address price rent deposit category type bedrooms bathrooms area availability status featured',
    });
  const data = favorites
    .filter((f) => f.property)
    .map((f) => ({
      ...f.toObject(),
      property: {
        ...f.property.toObject(),
        coverImage: f.property.images?.find((i) => i.isCover)?.url || f.property.images?.[0]?.url || '',
      },
    }));
  res.json({ success: true, data });
});

/** GET /api/favorites/ids */
const ids = asyncHandler(async (req, res) => {
  const favorites = await Favorite.find({ user: req.user._id }).select('property').lean();
  res.json({ success: true, data: favorites.map((f) => String(f.property)) });
});

/** POST /api/favorites/:propertyId – toggle */
const toggle = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.propertyId).select('_id');
  if (!property) throw ApiError.notFound('Property not found');
  const existing = await Favorite.findOne({ user: req.user._id, property: property._id });
  if (existing) {
    await existing.deleteOne();
    return res.json({ success: true, message: 'Removed from favorites', data: { isFavorite: false } });
  }
  await Favorite.create({ user: req.user._id, property: property._id });
  res.status(201).json({ success: true, message: 'Saved to favorites', data: { isFavorite: true } });
});

/** DELETE /api/favorites/:propertyId */
const remove = asyncHandler(async (req, res) => {
  await Favorite.findOneAndDelete({ user: req.user._id, property: req.params.propertyId });
  res.json({ success: true, message: 'Removed from favorites', data: { isFavorite: false } });
});

module.exports = { list, ids, toggle, remove };
