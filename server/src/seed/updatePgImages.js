'use strict';

/* eslint-disable no-console */
/**
 * Replace earlier demo photos on existing PG listings with room/facility-only
 * photos (rooms, beds and bathrooms — no people).
 *
 * Idempotent and development-only. Only `type: 'pg'` properties whose gallery
 * is empty, uses the generic Unsplash demo set, or still contains an earlier
 * people-in-room Pexels photo are changed. Other property types and
 * owner-uploaded photos are left untouched.
 *
 * Usage:
 *   npm run seed:pg-photos            # apply updates
 *   npm run seed:pg-photos -- --dry-run
 */
const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDB } = require('../config/db');
const Property = require('../models/Property');
const { LEGACY_PG_PHOTO_IDS, pgGallery } = require('./pgImages');

const legacyPexelsRegex = new RegExp(
  `images\\.pexels\\.com/photos/(${LEGACY_PG_PHOTO_IDS.join('|')})/`,
);
const legacyUnsplashRegex = /^https:\/\/images\.unsplash\.com\/photo-/;

async function run() {
  if (env.isProd) throw new Error('Refusing to modify a production database. Set NODE_ENV=development.');
  await connectDB();

  const dryRun = process.argv.includes('--dry-run');
  const filter = {
    type: 'pg',
    $or: [
      { images: { $exists: false } },
      { images: { $size: 0 } },
      { 'images.url': { $regex: legacyUnsplashRegex } },
      { 'images.url': { $regex: legacyPexelsRegex } },
    ],
  };

  const properties = await Property.find(filter).sort({ propertyId: 1 }).lean();
  if (!properties.length) {
    console.log('✅ No PG listings needed photo updates.');
    await mongoose.connection.close();
    return;
  }

  if (dryRun) {
    console.log(`🔍 Would update ${properties.length} PG listing(s).`);
    console.table(properties.slice(0, 10).map((p, i) => ({
      propertyId: p.propertyId,
      title: p.title,
      newCover: pgGallery(i)[0].url,
    })));
  } else {
    const ops = properties.map((p, i) => ({
      updateOne: {
        filter: { _id: p._id },
        update: { $set: { images: pgGallery(i) } },
      },
    }));
    const result = await Property.bulkWrite(ops, { ordered: false });
    console.table({
      matched: properties.length,
      bulkMatched: result.matchedCount,
      modified: result.modifiedCount,
    });
  }

  await mongoose.connection.close();
}

run().catch(async (err) => {
  console.error('❌ Could not update PG photos:', err.message);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
