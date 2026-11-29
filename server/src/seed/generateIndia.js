'use strict';

/* Deterministic India-wide demo listings used by seed.js. */

const { ALL_CITIES, INDIA, MAJOR_CITIES, TIER1_CITIES } = require('../constants/india');

const PG_AMENITIES = [
  'Wi-Fi Ready', 'High-speed Internet', '24x7 Security', 'CCTV Surveillance', 'Power Backup',
  'Air Conditioning', 'Laundry Service', 'Housekeeping', 'Cafeteria', 'Study Room',
];

const areAs = (city) => {
  const prefixes = {
    Mumbai: ['Andheri West', 'Powai', 'Bandra'], Pune: ['Kothrud', 'Baner', 'Hinjewadi'],
    Bengaluru: ['Indiranagar', 'Koramangala', 'Whitefield'], Delhi: ['Karol Bagh', 'Rohini', 'Dwarka'],
    'New Delhi': ['Karol Bagh', 'Rohini', 'Dwarka'], Gurugram: ['Sector 14', 'Sector 56', 'MG Road'],
    Noida: ['Sector 62', 'Sector 18', 'Sector 137'], Hyderabad: ['Gachibowli', 'Madhapur', 'Secunderabad'],
    Chennai: ['Adyar', 'Velachery', 'Anna Nagar'], Kolkata: ['Salt Lake', 'Park Street', 'New Town'],
  };
  const list = prefixes[city] || ['City Centre', 'Station Road', 'Civil Lines'];
  return list;
};

const bool = (n) => n % 2 === 0;

/**
 * Build an additional propertyData array covering every Indian state/UT.
 * Shapes match the literal objects in seed.js so the existing create loop works.
 */
function generateIndiaListings(owner1, owner2, agent1, agent2) {
  const out = [];
  let n = 0;
  const next = () => { n += 1; return n; };

  ALL_CITIES.forEach(({ city, state, lng, lat }, index) => {
    const major = MAJOR_CITIES.has(city);
    const areas = areAs(city);
    const area = areas[index % areas.length];
    const base = TIER1_CITIES.has(city) ? 19000 : 9500;

    // Student PG in every listed city.
    {
      const i = next();
      const roomType = ['single', 'double', 'triple'][index % 3];
      const genderPolicy = ['boys', 'girls', 'unisex'][index % 3];
      const food = index % 3 === 0 ? 'veg' : index % 3 === 1 ? 'both' : 'none';
      const rent = Math.round((base * (roomType === 'single' ? 1 : roomType === 'double' ? 0.72 : 0.52)) / 500) * 500;
      out.push({
        title: `Student PG near ${area}, ${city}`,
        type: 'pg', category: 'rent', owner: index % 2 ? owner1 : owner2, agent: index % 2 ? agent2 : agent1,
        rent, deposit: rent * 2, maintenanceCharge: major ? 2500 : 1500,
        area: roomType === 'single' ? 220 : roomType === 'double' ? 300 : 380,
        bedrooms: 0, bathrooms: 1, balconies: 0, floorNumber: (index % 4) + 1, totalFloors: 6, yearBuilt: 2018 + (index % 7),
        furnishing: index % 3 === 0 ? 'fully_furnished' : 'semi_furnished', parking: 0, petFriendly: false,
        amenities: PG_AMENITIES.filter((_, k) => k % 2 === 0 || k === 0).slice(0, 7),
        pgDetails: {
          roomType, genderPolicy, food, idealFor: ['student'],
          totalBeds: 24 + (index % 5) * 6, availableBeds: 2 + (index % 6),
          stayDuration: 'monthly',
          houseRules: 'No smoking. Visitors allowed in the common area until 10 PM. Deposit refundable after 30-day notice.',
        },
        featured: index < 4, trending: index % 5 === 0, availability: 'available',
        address: { line1: `${area}, Near ${city} Central Library`, city, state, zip: '', landmark: 'Close to college and metro' },
        coordinates: [lng + (i % 3) * 0.006, lat + (i % 4) * 0.005],
        views: 240 + (i * 37) % 1800, imageStart: i % 24,
        description: `A student-friendly PG in ${area}, ${city} with furnished rooms, high-speed internet, laundry and a quiet study room. Walking distance to colleges, libraries and public transport. Flexible monthly stays with a refundable deposit.`,
        nearby: [
          { name: `${city} Central College`, type: 'college', distanceKm: 0.8 },
          { name: `${area} Metro / Bus Stop`, type: 'transport', distanceKm: 0.4 },
          { name: `${city} General Hospital`, type: 'hospital', distanceKm: 2.1 },
        ],
      });
    }

    // A second PG in major cities, aimed at working professionals.
    if (major) {
      const i = next();
      const rent = Math.round((base * 0.9) / 500) * 500;
      out.push({
        title: `Working Professional PG in ${area}, ${city}`,
        type: 'pg', category: 'rent', owner: index % 2 ? owner2 : owner1, agent: index % 2 ? agent1 : agent2,
        rent, deposit: rent * 2, maintenanceCharge: 3200,
        area: 290, bedrooms: 0, bathrooms: 1, balconies: 0, floorNumber: (index % 6) + 2, totalFloors: 10, yearBuilt: 2020 + (index % 5),
        furnishing: 'fully_furnished', parking: 0, petFriendly: false,
        amenities: PG_AMENITIES.slice(0, 8),
        pgDetails: {
          roomType: 'single', genderPolicy: bool(index) ? 'coed' : 'unisex',
          food: index % 2 ? 'both' : 'nonveg', idealFor: ['worker', 'employee'],
          totalBeds: 40 + (index % 4) * 8, availableBeds: 3 + (index % 5),
          stayDuration: index % 2 ? 'quarterly' : 'monthly',
          houseRules: 'Quiet hours after 11 PM. In-house housekeeping twice a week. Lockers available on request.',
        },
        featured: false, trending: index % 3 === 0, availability: 'available',
        address: { line1: `${area}, IT Corridor`, city, state, zip: '', landmark: 'Near business district' },
        coordinates: [lng + 0.009, lat - 0.006],
        views: 520 + (i * 53) % 1600, imageStart: i % 24,
        description: `A comfortable PG for working professionals in ${area}, ${city}. Fully furnished rooms, high-speed internet, housekeeping and flexible Monthly/Quarterly plans. Close to offices, metro and everyday essentials.`,
        nearby: [
          { name: `${city} Business Park`, type: 'workplace', distanceKm: 1.2 },
          { name: `${area} Metro Station`, type: 'transport', distanceKm: 0.6 },
          { name: `${city} Multi-speciality Hospital`, type: 'hospital', distanceKm: 2.4 },
        ],
      });
    }
  });

  // One conventional rental per state/UT so the whole country is represented.
  INDIA.forEach(({ state, cities }, index) => {
    const [city, lng, lat] = cities[0];
    const major = MAJOR_CITIES.has(city);
    const i = next();
    const rent = Math.round(((major ? 32000 : 15000) + (index % 4) * 2500) / 500) * 500;
    out.push({
      title: `2 BHK apartment in ${city}`,
      type: 'apartment', category: 'rent', owner: index % 2 ? owner1 : owner2, agent: index % 2 ? agent1 : agent2,
      rent, deposit: rent * 2, maintenanceCharge: major ? 3200 : 1800,
      area: 980 + (index % 5) * 60, bedrooms: 2, bathrooms: 2, balconies: 1,
      floorNumber: (index % 7) + 1, totalFloors: 12, yearBuilt: 2016 + (index % 8),
      furnishing: index % 2 ? 'semi_furnished' : 'unfurnished', parking: 1, petFriendly: false,
      amenities: ['24x7 Security', 'Power Backup', 'High-speed Lift', 'CCTV Surveillance', 'Visitor Parking'],
      featured: false, trending: index % 6 === 0, availability: 'available',
      address: { line1: `Residential Area, ${city}`, city, state, zip: '', landmark: 'Well-connected neighbourhood' },
      coordinates: [lng + 0.004, lat + 0.003],
      views: 300 + (i * 41) % 1400, imageStart: i % 24,
      description: `A well-maintained 2 BHK apartment in ${city}, ${state}. Bright rooms, a modular kitchen and a balcony, with schools, markets and transport close by. Available immediately for a long-term renter.`,
      nearby: [
        { name: `${city} Public School`, type: 'school', distanceKm: 1.0 },
        { name: `${city} Bus Stand`, type: 'transport', distanceKm: 0.9 },
        { name: `${city} Hospital`, type: 'hospital', distanceKm: 2.2 },
      ],
    });
  });

  return out;
}

module.exports = { generateIndiaListings };
