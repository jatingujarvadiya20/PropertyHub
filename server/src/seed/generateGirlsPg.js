'use strict';

/* Girls-only PG / co-living listings: Gujarat-heavy, with every Indian state/UT represented. */

const { INDIA, ALL_CITIES, MAJOR_CITIES, TIER1_CITIES } = require('../constants/india');
const { GUJARAT_AREAS } = require('./generateCatalog');

const PREFIXES = [
  'Safe & Secure', 'Premium', 'Student-Friendly', 'Homely',
  'Working Women', 'Well-located', 'Comfortable', 'Modern',
];
const ROOM_TYPES = ['single', 'double', 'triple', 'dormitory'];
const ROOM_LABELS = {
  single: 'Single Room', double: 'Double Sharing', triple: 'Triple Sharing', dormitory: 'Dormitory Bed',
};
const ROOM_FACTORS = { single: 1, double: 0.78, triple: 0.62, dormitory: 0.45 };
const FOODS = ['veg', 'both', 'nonveg', 'both'];
const GUJARAT_RENT = {
  Ahmedabad: 12500, Surat: 10500, Vadodara: 9500,
  Rajkot: 8500, Gandhinagar: 10500, Jamnagar: 8000,
};
const PER_GUJARAT_CITY = 12;

const AMENITIES = [
  '24x7 Security', 'CCTV Surveillance', 'Women Warden', 'High-speed Internet', 'Wi-Fi Ready',
  'Power Backup', 'Laundry Service', 'Housekeeping', 'Air Conditioning', 'Study Room',
];

const AREAS = {
  Mumbai: ['Andheri West', 'Powai', 'Bandra West'],
  Pune: ['Kothrud', 'Baner', 'Hinjewadi'],
  Bengaluru: ['Indiranagar', 'Koramangala', 'Whitefield'],
  'New Delhi': ['Karol Bagh', 'Rohini', 'Dwarka'],
  Delhi: ['Karol Bagh', 'Rohini', 'Dwarka'],
  Gurugram: ['Sector 14', 'Sector 56', 'MG Road'],
  Noida: ['Sector 62', 'Sector 18', 'Sector 137'],
  Hyderabad: ['Gachibowli', 'Madhapur', 'Secunderabad'],
  Chennai: ['Adyar', 'Velachery', 'Anna Nagar'],
  Kolkata: ['Salt Lake', 'Park Street', 'New Town'],
};

function makeListing({ index, city, state, area, lng, lat, base, owner, agent }) {
  const roomType = ROOM_TYPES[index % ROOM_TYPES.length];
  const label = ROOM_LABELS[roomType];
  const jitter = 1 + ((index % 5) - 2) * 0.05;
  const rent = Math.round((base * ROOM_FACTORS[roomType] * jitter) / 500) * 500;
  const prefix = PREFIXES[index % PREFIXES.length];
  const nearby = [
    { name: `${area} Women's College`, type: 'college', distanceKm: 0.6 + (index % 4) * 0.3 },
    { name: `${city} Metro / Bus Stop`, type: 'transport', distanceKm: 0.4 + (index % 3) * 0.2 },
    { name: `${city} General Hospital`, type: 'hospital', distanceKm: 1.5 + (index % 5) * 0.4 },
    { name: `${area} Market`, type: 'shopping', distanceKm: 0.9 + (index % 4) * 0.3 },
  ];
  const areaSqft = { single: 220, double: 300, triple: 380, dormitory: 160 }[roomType];

  return {
    title: `${prefix} Girls PG (${label}) in ${area}, ${city}`,
    type: 'pg',
    category: 'rent',
    owner,
    agent,
    rent,
    deposit: rent * 2,
    maintenanceCharge: 1000 + (index % 4) * 250,
    area: areaSqft,
    bedrooms: 0,
    bathrooms: roomType === 'single' || roomType === 'double' ? 1 : 2,
    balconies: 0,
    floorNumber: (index % 6) + 1,
    totalFloors: 8 + (index % 5),
    yearBuilt: 2019 + (index % 6),
    furnishing: index % 5 === 0 ? 'semi_furnished' : 'fully_furnished',
    parking: 0,
    petFriendly: false,
    amenities: AMENITIES,
    pgDetails: {
      roomType,
      genderPolicy: 'girls',
      food: FOODS[index % FOODS.length],
      idealFor: index % 3 === 0 ? ['student'] : index % 3 === 1 ? ['worker', 'employee'] : ['student', 'worker'],
      totalBeds: 20 + (index % 6) * 6,
      availableBeds: 1 + (index % 7),
      stayDuration: index % 3 === 0 ? 'monthly' : 'quarterly',
      houseRules: 'Women-only premises. Government ID and a local guardian contact required at check-in. Visitors are welcome in the common area until 9 PM. Quiet hours after 10 PM. Deposit refundable after a 30-day notice.',
    },
    featured: index % PER_GUJARAT_CITY === 0,
    trending: index % 5 === 0,
    availability: index % 23 === 0 ? 'occupied' : 'available',
    address: { line1: `${area}, ${city}`, city, state, zip: '', landmark: nearby[1].name },
    coordinates: [
      Number((lng + (index % 4) * 0.003).toFixed(4)),
      Number((lat + (index % 3) * 0.003).toFixed(4)),
    ],
    views: 300 + ((index * 83) % 2400),
    imageStart: index % 24,
    description: `A women-only PG in ${area}, ${city}, ${state} offering a ${label.toLowerCase()} with furnished rooms, CCTV surveillance and a resident women warden. High-speed internet, laundry and housekeeping are included, and colleges, offices, transport and everyday shops are close by. Flexible stays with a refundable deposit.`,
    nearby,
  };
}

/**
 * Build girls-only PG listings. Gujarat gets the deepest inventory (12 per
 * major city); every other Indian city/UT gets at least one listing.
 */
function generateGirlsPgListings(owner1, owner2, agent1, agent2) {
  const out = [];
  const owners = [owner1, owner2];
  const agents = [agent1, agent2];
  let n = 0;

  const gujaratCities = INDIA.find((entry) => entry.state === 'Gujarat').cities;
  Object.keys(GUJARAT_AREAS).forEach((city) => {
    const areas = GUJARAT_AREAS[city];
    const [, lng, lat] = gujaratCities.find(([name]) => name === city);
    for (let k = 0; k < PER_GUJARAT_CITY; k += 1) {
      const index = n++;
      out.push(makeListing({
        index, city, state: 'Gujarat', area: areas[k % areas.length], lng, lat,
        base: GUJARAT_RENT[city], owner: owners[index % 2], agent: agents[index % 2],
      }));
    }
  });

  ALL_CITIES.filter((entry) => entry.state !== 'Gujarat').forEach(({ city, state, lng, lat }, index) => {
    const areas = AREAS[city] || ['City Centre', 'Station Road', 'Civil Lines'];
    const base = TIER1_CITIES.has(city) ? 18000 : MAJOR_CITIES.has(city) ? 13000 : 9000;
    const i = n++;
    out.push(makeListing({
      index: i, city, state, area: areas[index % areas.length], lng, lat,
      base, owner: owners[i % 2], agent: agents[i % 2],
    }));
  });

  return out;
}

module.exports = { generateGirlsPgListings, PER_GUJARAT_CITY };
