'use strict';

/* Deterministic supplemental listings: Gujarat-heavy, with every Indian state/UT represented. */

const { INDIA } = require('../constants/india');

const GUJARAT_AREAS = {
  Ahmedabad: ['Satellite', 'Prahlad Nagar', 'Vastrapur', 'SG Highway', 'Motera', 'Bopal'],
  Surat: ['Vesu', 'Adajan', 'Piplod', 'Dumas Road', 'Pal', 'Athwalines'],
  Vadodara: ['Alkapuri', 'Gotri', 'Vasna', 'Manjalpur', 'Karelibaug'],
  Rajkot: ['Kalavad Road', 'Nana Mava', 'Gomti Circle', 'Bedwa Road'],
  Gandhinagar: ['Sector 21', 'Sector 11', 'Infocity', 'Sector 27'],
  Jamnagar: ['Bedi Road', 'Gulabnagar', 'Ranjit Sagar', 'Reliance Township'],
};

const GUJARAT_RENT = { Ahmedabad: 32000, Surat: 25000, Vadodara: 22000, Rajkot: 18000, Gandhinagar: 24000, Jamnagar: 16000 };
const GUJARAT_SALE = { Ahmedabad: 9200000, Surat: 7200000, Vadodara: 6200000, Rajkot: 4800000, Gandhinagar: 6800000, Jamnagar: 4200000 };

const TYPE_LABELS = {
  apartment: 'Apartment', house: 'Family Home', villa: 'Villa', bungalow: 'Bungalow',
  plot: 'Residential Plot', office: 'Office Space', commercial: 'Commercial Space', pg: 'PG / Co-living Room',
};

const AMENITIES = {
  home: ['24x7 Security', 'Covered Parking', 'Power Backup', 'High-speed Lift', 'CCTV Surveillance', 'Visitor Parking'],
  premium: ['Swimming Pool', 'Gymnasium', '24x7 Security', 'Covered Parking', 'Power Backup', 'Clubhouse', 'Landscaped Garden', 'High-speed Lift'],
  office: ['High-speed Internet', 'Central Air Conditioning', '24x7 Security', 'Power Backup', 'Conference Room', 'Covered Parking', 'Fire Safety'],
  plot: ['Gated Community', 'Internal Roads', 'Water Connection', 'Electricity Connection'],
};

// 38 Gujarat listings: every requested type, both rent and buy, plus PG.
const GUJARAT_PLAN = [
  ['apartment', 'rent'], ['apartment', 'rent'], ['apartment', 'rent'], ['apartment', 'rent'], ['apartment', 'rent'], ['apartment', 'rent'],
  ['apartment', 'sale'], ['apartment', 'sale'], ['apartment', 'sale'], ['apartment', 'sale'], ['apartment', 'sale'],
  ['house', 'rent'], ['house', 'rent'], ['house', 'rent'], ['house', 'sale'], ['house', 'sale'], ['house', 'sale'],
  ['villa', 'rent'], ['villa', 'rent'], ['villa', 'sale'], ['villa', 'sale'], ['villa', 'sale'],
  ['bungalow', 'rent'], ['bungalow', 'rent'], ['bungalow', 'sale'], ['bungalow', 'sale'],
  ['plot', 'sale'], ['plot', 'sale'], ['plot', 'sale'], ['plot', 'sale'],
  ['office', 'commercial'], ['office', 'commercial'], ['office', 'commercial'],
  ['commercial', 'commercial'], ['commercial', 'commercial'], ['commercial', 'commercial'],
  ['pg', 'rent'], ['pg', 'rent'],
];

const OTHER_TYPES = ['apartment', 'house', 'villa', 'bungalow', 'plot', 'office', 'commercial'];

const specsFor = (type, index) => {
  switch (type) {
    case 'pg': return { bedrooms: 0, bathrooms: 1, balconies: 0, area: 240 + (index % 4) * 40, furnishing: 'fully_furnished' };
    case 'plot': return { bedrooms: 0, bathrooms: 0, balconies: 0, area: 1800 + (index % 5) * 300, furnishing: 'unfurnished' };
    case 'office': return { bedrooms: 0, bathrooms: 2 + (index % 3), balconies: 0, area: 1800 + (index % 6) * 350, furnishing: index % 2 ? 'semi_furnished' : 'fully_furnished' };
    case 'commercial': return { bedrooms: 0, bathrooms: 2, balconies: 0, area: 1200 + (index % 5) * 250, furnishing: 'unfurnished' };
    case 'house': return { bedrooms: 3 + (index % 3), bathrooms: 3 + (index % 2), balconies: 2, area: 1900 + (index % 5) * 220, furnishing: index % 2 ? 'semi_furnished' : 'unfurnished' };
    case 'villa': return { bedrooms: 3 + (index % 3), bathrooms: 4 + (index % 2), balconies: 3, area: 2600 + (index % 5) * 300, furnishing: index % 2 ? 'semi_furnished' : 'fully_furnished' };
    case 'bungalow': return { bedrooms: 4 + (index % 2), bathrooms: 4 + (index % 2), balconies: 2, area: 3000 + (index % 4) * 400, furnishing: 'semi_furnished' };
    default: return { bedrooms: 2 + (index % 2), bathrooms: 2 + (index % 2), balconies: 1 + (index % 2), area: 1050 + (index % 6) * 150, furnishing: index % 2 ? 'semi_furnished' : 'fully_furnished' };
  }
};

const priceFor = (type, category, city, index) => {
  const rentBase = GUJARAT_RENT[city] || 18000;
  const saleBase = GUJARAT_SALE[city] || 5000000;
  const jitter = 1 + ((index % 5) - 2) * 0.12;
  if (category === 'commercial') return { rent: Math.round((rentBase * 2.3 * jitter) / 1000) * 1000, price: 0 };
  if (type === 'pg') return { rent: Math.round((rentBase * 0.38 * jitter) / 500) * 500, price: 0 };
  if (category === 'rent') return { rent: Math.round((rentBase * jitter) / 500) * 500, price: 0 };
  return { rent: 0, price: Math.round((saleBase * jitter * (type === 'plot' ? 0.7 : 1)) / 100000) * 100000 };
};

const nearbyFor = (city, area) => [
  { name: `${area} Public School`, type: 'school', distanceKm: 0.8 + (city.length % 3) * 0.3 },
  { name: `${city} Multi-speciality Hospital`, type: 'hospital', distanceKm: 1.6 + (area.length % 4) * 0.4 },
  { name: `${area} Bus / Metro Stop`, type: 'transport', distanceKm: 0.4 + (area.length % 3) * 0.2 },
  { name: `${city} Central Market`, type: 'shopping', distanceKm: 1.2 + (area.length % 4) * 0.5 },
];

function makeListing({ index, city, state, area, type, category, owner, alternateOwner, agent, lng, lat }) {
  const spec = specsFor(type, index);
  const { rent, price } = priceFor(type, category, city, index);
  const label = TYPE_LABELS[type] || type;
  const purpose = category === 'rent' ? 'for rent' : category === 'sale' ? 'for sale' : 'for lease';
  const amenities = ['plot', 'office', 'pg'].includes(type) ? AMENITIES[type === 'pg' ? 'home' : type] : index % 3 === 0 ? AMENITIES.premium : AMENITIES.home;
  const nearby = nearbyFor(city, area);
  const description = `A ${spec.bedrooms ? `${spec.bedrooms} bedroom ` : ''}${label.toLowerCase()} ${purpose} in ${area}, ${city}, ${state}. ${spec.area.toLocaleString('en-IN')} sqft with ${spec.furnishing.replace('_', ' ')} interiors, ${spec.parking !== undefined ? 'dedicated parking and ' : ''}easy access to schools, markets and public transport. Listed for buyers and renters who want a clear, straightforward viewing experience.`;

  return {
    title: `${index % 4 === 0 ? 'Premium' : index % 3 === 0 ? 'Spacious' : 'Well-located'} ${label} in ${area}, ${city}`,
    type,
    category,
    owner: index % 2 ? owner : alternateOwner,
    agent,
    rent,
    price,
    deposit: rent ? rent * 2 : 0,
    maintenanceCharge: rent ? 1500 + (index % 5) * 400 : 0,
    area: spec.area,
    bedrooms: spec.bedrooms,
    bathrooms: spec.bathrooms,
    balconies: spec.balconies,
    floorNumber: ['plot', 'bungalow', 'house'].includes(type) ? 0 : (index % 8) + 1,
    totalFloors: ['plot', 'bungalow', 'house'].includes(type) ? 0 : 8 + (index % 8),
    yearBuilt: 2014 + (index % 10),
    furnishing: spec.furnishing,
    parking: ['plot', 'pg'].includes(type) ? 0 : 1 + (index % 3),
    petFriendly: index % 4 === 0,
    amenities,
    pgDetails: type === 'pg'
      ? {
          roomType: ['single', 'double', 'triple'][index % 3],
          genderPolicy: ['boys', 'girls', 'unisex'][index % 3],
          food: index % 2 ? 'both' : 'veg',
          idealFor: ['student', 'worker'],
          totalBeds: 18 + (index % 5) * 5,
          availableBeds: 2 + (index % 4),
          stayDuration: 'monthly',
          houseRules: 'Quiet hours after 10 PM. Deposit refundable after a 30-day notice.',
        }
      : undefined,
    featured: index < 3,
    trending: index % 4 === 0,
    availability: index % 11 === 0 ? 'occupied' : 'available',
    address: { line1: `${area}, ${city}`, city, state, zip: '', landmark: nearby[0].name },
    coordinates: [Number((lng + (index % 5) * 0.004).toFixed(4)), Number((lat + (index % 4) * 0.003).toFixed(4))],
    views: 420 + ((index * 97) % 3200),
    imageStart: index % 24,
    description,
    nearby,
  };
}

/**
 * Build supplemental conventional listings. Gujarat receives the deepest
 * inventory; every other state/UT receives at least one listing.
 */
function generateCatalogListings(owner, alternateOwner, agent) {
  const out = [];
  let n = 0;

  GUJARAT_PLAN.forEach(([type, category], i) => {
    const cities = Object.keys(GUJARAT_AREAS);
    const city = cities[i % cities.length];
    const areas = GUJARAT_AREAS[city];
    const area = areas[Math.floor(i / cities.length) % areas.length];
    const [lng, lat] = INDIA.find((entry) => entry.state === 'Gujarat').cities.find(([c]) => c === city).slice(1);
    out.push(makeListing({ index: n++, city, state: 'Gujarat', area, type, category, owner, alternateOwner, agent, lng, lat }));
  });

  INDIA.filter((entry) => entry.state !== 'Gujarat').forEach((entry, i) => {
    const [city, lng, lat] = entry.cities[0];
    const type = OTHER_TYPES[i % OTHER_TYPES.length];
    const category = type === 'plot' ? 'sale' : type === 'office' || type === 'commercial' ? 'commercial' : i % 3 === 0 ? 'sale' : 'rent';
    const area = city === 'New Delhi' ? 'Connaught Place' : city === 'Port Blair' ? 'Aberdeen Jetty' : 'Central Business District';
    out.push(makeListing({ index: n++, city, state: entry.state, area, type, category, owner, alternateOwner, agent, lng, lat }));
  });

  return out;
}

module.exports = { generateCatalogListings, GUJARAT_PLAN, GUJARAT_AREAS };
