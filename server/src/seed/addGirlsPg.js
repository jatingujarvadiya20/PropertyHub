'use strict';

/* eslint-disable no-console */
/**
 * Incrementally add girls-only PG listings to an existing development database.
 * Idempotent: listings with an existing PH-GPG-* propertyId are skipped, so it
 * is safe to run more than once. A full `npm run seed:fresh` also includes them.
 */
const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Property = require('../models/Property');
const { propertyQR } = require('../services/qr');
const { slugify } = require('../utils/slug');
const { generateGirlsPgListings } = require('./generateGirlsPg');

const { pgGallery } = require('./pgImages');

async function run() {
  if (env.isProd) throw new Error('Refusing to modify a production database. Set NODE_ENV=development.');
  await connectDB();

  const [owner1, owner2, agent1, agent2, admin] = await Promise.all([
    User.findOne({ email: 'owner@propertyhub.dev' }),
    User.findOne({ email: 'priya@propertyhub.dev' }),
    User.findOne({ email: 'agent@propertyhub.dev' }),
    User.findOne({ email: 'riya@propertyhub.dev' }),
    User.findOne({ role: 'superadmin' }),
  ]);
  if (!owner1 || !owner2 || !agent1 || !agent2 || !admin) {
    throw new Error('Demo users are missing. Run `npm run seed:fresh` first.');
  }

  const data = generateGirlsPgListings(owner1, owner2, agent1, agent2);
  const approvedAt = new Date(Date.now() - 20 * 86400000);
  let created = 0;
  let skipped = 0;

  for (let i = 0; i < data.length; i += 1) {
    const d = data[i];
    const propertyId = `PH-GPG-${String(i + 1).padStart(4, '0')}`;
    // eslint-disable-next-line no-await-in-loop
    if (await Property.exists({ propertyId })) { skipped += 1; continue; }
    const property = await Property.create({
      propertyId,
      source: {
        provider: 'seed',
        label: 'Demo catalog listing',
        verified: false,
        note: 'Demonstration girls-only PG listing for exploring PropertyHub. Confirm availability and price before booking.',
      },
      title: d.title,
      slug: `${slugify(d.title)}-gpg${String(i + 1).padStart(3, '0')}`,
      description: d.description,
      type: d.type,
      category: d.category,
      status: 'approved',
      availability: d.availability,
      price: 0,
      rent: d.rent,
      deposit: d.deposit,
      maintenanceCharge: d.maintenanceCharge,
      serviceCharge: 499,
      area: d.area,
      areaUnit: 'sqft',
      bedrooms: 0,
      bathrooms: d.bathrooms,
      balconies: 0,
      floorNumber: d.floorNumber,
      totalFloors: d.totalFloors,
      yearBuilt: d.yearBuilt,
      furnishing: d.furnishing,
      parking: 0,
      petFriendly: false,
      amenities: d.amenities,
      pgDetails: d.pgDetails,
      address: { ...d.address, country: 'India' },
      location: { type: 'Point', coordinates: d.coordinates },
      nearby: d.nearby,
      owner: d.owner._id,
      agent: d.agent._id,
      createdBy: d.agent._id,
      images: pgGallery(d.imageStart),
      featured: d.featured,
      trending: d.trending,
      views: d.views,
      availableFrom: new Date(Date.now() - 10 * 86400000),
      approvedBy: admin._id,
      approvedAt,
      // Agent brokerage rate, separately agreed between agent and client;
      // it is not a platform fee, subscription or commission deducted by PropertyHub.
      commissionRate: 2,
      history: [
        { action: 'created', note: 'Girls-only PG added to catalog', by: d.agent._id, at: approvedAt },
        { action: 'approved', note: 'Approved by admin', by: admin._id, at: approvedAt },
      ],
    });
    property.qrCode = await propertyQR(property);
    await property.save();
    created += 1;
  }

  const gujarat = await Property.countDocuments({ type: 'pg', 'pgDetails.genderPolicy': 'girls', status: 'approved', 'address.state': 'Gujarat' });
  const nationwide = await Property.countDocuments({ type: 'pg', 'pgDetails.genderPolicy': 'girls', status: 'approved' });
  console.log(`✅ Girls-only PG listings: ${created} added, ${skipped} already present`);
  console.table({ created, skipped, totalInScript: data.length, gujaratGirlsPg: gujarat, totalGirlsPg: nationwide });
  await mongoose.connection.close();
}

run().catch(async (err) => {
  console.error('❌ Could not add girls PG listings:', err.message);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
