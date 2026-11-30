'use strict';

const mongoose = require('mongoose');

const PROPERTY_TYPES = ['apartment', 'house', 'villa', 'bungalow', 'plot', 'office', 'commercial', 'pg'];
const CATEGORIES = ['sale', 'rent', 'commercial'];
const STATUSES = ['draft', 'pending', 'approved', 'rejected', 'archived'];
const AVAILABILITY = ['available', 'occupied', 'sold', 'under_maintenance'];
const FURNISHING = ['unfurnished', 'semi_furnished', 'fully_furnished'];
const PG_ROOM_TYPES = ['single', 'double', 'triple', 'dormitory'];
const PG_GENDER_POLICIES = ['boys', 'girls', 'coed', 'unisex'];
const PG_FOOD = ['veg', 'nonveg', 'both', 'none'];
const PG_AUDIENCES = ['student', 'worker', 'employee'];

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: String,
    caption: String,
    isCover: { type: Boolean, default: false },
  },
  { _id: true }
);

const pgDetailsSchema = new mongoose.Schema(
  {
    roomType: { type: String, enum: PG_ROOM_TYPES, default: 'single', index: true },
    genderPolicy: { type: String, enum: PG_GENDER_POLICIES, default: 'unisex', index: true },
    food: { type: String, enum: PG_FOOD, default: 'none' },
    idealFor: [{ type: String, enum: PG_AUDIENCES }],
    totalBeds: { type: Number, min: 0, default: 0 },
    availableBeds: { type: Number, min: 0, default: 0 },
    stayDuration: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'flexible'], default: 'monthly' },
    houseRules: { type: String, maxlength: 500, default: '' },
  },
  { _id: false }
);

const propertySchema = new mongoose.Schema(
  {
    propertyId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    description: { type: String, required: true, maxlength: 5000 },
    type: { type: String, enum: PROPERTY_TYPES, required: true, index: true },
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    status: { type: String, enum: STATUSES, default: 'draft', index: true },
    availability: { type: String, enum: AVAILABILITY, default: 'available', index: true },

    price: { type: Number, min: 0, default: 0 },
    rent: { type: Number, min: 0, default: 0 },
    deposit: { type: Number, min: 0, default: 0 },
    maintenanceCharge: { type: Number, min: 0, default: 0 },
    serviceCharge: { type: Number, min: 0, default: 0 },

    area: { type: Number, min: 0, required: true },
    areaUnit: { type: String, enum: ['sqft', 'sqm', 'sqyd'], default: 'sqft' },
    bedrooms: { type: Number, min: 0, default: 0 },
    bathrooms: { type: Number, min: 0, default: 0 },
    balconies: { type: Number, min: 0, default: 0 },
    floors: { type: Number, min: 0, default: 0 },
    floorNumber: { type: Number, default: 0 },
    totalFloors: { type: Number, default: 0 },
    yearBuilt: Number,
    furnishing: { type: String, enum: FURNISHING, default: 'unfurnished' },
    parking: { type: Number, min: 0, default: 0 },
    petFriendly: { type: Boolean, default: false },
    amenities: [{ type: String, trim: true }],
    pgDetails: { type: pgDetailsSchema, default: undefined },

    address: {
      line1: { type: String, required: true },
      line2: String,
      city: { type: String, required: true, index: true },
      state: { type: String, required: true },
      country: { type: String, default: 'India' },
      zip: String,
      landmark: String,
    },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: {
        type: [Number], // [lng, lat]
        default: [72.8777, 19.076],
        validate: {
          validator: (v) => Array.isArray(v) && v.length === 2 && v[0] >= -180 && v[0] <= 180 && v[1] >= -90 && v[1] <= 90,
          message: 'Invalid coordinates',
        },
      },
    },
    nearby: [
      {
        name: String,
        type: { type: String, enum: ['school', 'college', 'workplace', 'hospital', 'transport', 'shopping', 'park', 'other'] },
        distanceKm: Number,
      },
    ],

    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    images: { type: [imageSchema], default: [] },
    videos: [{ url: String, publicId: String, title: String }],
    documents: [{ name: String, url: String, publicId: String }],
    qrCode: String,

    source: {
      provider: { type: String, enum: ['seed', 'owner', 'google', 'partner'], default: 'owner', index: true },
      label: String,
      placeId: String,
      url: String,
      attribution: String,
      note: String,
      verified: { type: Boolean, default: false },
      importedAt: Date,
    },
    priceOnRequest: { type: Boolean, default: false },

    featured: { type: Boolean, default: false, index: true },
    trending: { type: Boolean, default: false, index: true },
    views: { type: Number, default: 0 },
    inquiriesCount: { type: Number, default: 0 },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    availableFrom: Date,
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,
    rejectionReason: String,
    commissionRate: { type: Number, min: 0, max: 25, default: 2 },
    history: [
      {
        action: String,
        note: String,
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

propertySchema.index({ location: '2dsphere' });
propertySchema.index({ title: 'text', description: 'text', 'address.city': 'text', 'address.line1': 'text' });
propertySchema.index({ category: 1, type: 1, status: 1, availability: 1 });
propertySchema.index({ price: 1, rent: 1, area: 1, bedrooms: 1 });
propertySchema.index({ createdAt: -1 });
propertySchema.index({ type: 1, 'pgDetails.genderPolicy': 1, 'pgDetails.roomType': 1 });
propertySchema.index({ 'source.placeId': 1 }, { unique: true, sparse: true });

propertySchema.virtual('coverImage').get(function () {
  const cover = this.images?.find((i) => i.isCover) || this.images?.[0];
  return cover?.url || '';
});

propertySchema.statics.PROPERTY_TYPES = PROPERTY_TYPES;
propertySchema.statics.CATEGORIES = CATEGORIES;
propertySchema.statics.STATUSES = STATUSES;
propertySchema.statics.AVAILABILITY = AVAILABILITY;
propertySchema.statics.FURNISHING = FURNISHING;
propertySchema.statics.PG_ROOM_TYPES = PG_ROOM_TYPES;
propertySchema.statics.PG_GENDER_POLICIES = PG_GENDER_POLICIES;
propertySchema.statics.PG_FOOD = PG_FOOD;
propertySchema.statics.PG_AUDIENCES = PG_AUDIENCES;

module.exports = mongoose.model('Property', propertySchema);
