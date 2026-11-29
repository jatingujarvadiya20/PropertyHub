'use strict';

/* eslint-disable no-console */
/**
 * PropertyHub demo seed.
 * Creates demo users for every role, listings, leases, agreements, payments,
 * maintenance tickets, leads, visits, applications, conversations and reviews.
 *
 * Usage: npm run seed  (development only – wipes the PropertyHub database)
 */
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDB } = require('../config/db');
const { buildRentSchedule } = require('../utils/rent');
const { defaultTerms, defaultClauses } = require('../services/lease');
const { propertyQR } = require('../services/qr');
const { transactionCode, receiptNumber, ticketId, applicationNumber, conversationCode, purchaseCode, payoutCode } = require('../utils/ids');
const { slugify } = require('../utils/slug');
const { generateIndiaListings } = require('./generateIndia');
const { generateCatalogListings } = require('./generateCatalog');
const { generateGirlsPgListings } = require('./generateGirlsPg');
const { pgGallery } = require('./pgImages');

const User = require('../models/User');
const Property = require('../models/Property');
const Rental = require('../models/Rental');
const RentalAgreement = require('../models/RentalAgreement');
const RentalApplication = require('../models/RentalApplication');
const Payment = require('../models/Payment');
const Purchase = require('../models/Purchase');
const Payout = require('../models/Payout');
const Transaction = require('../models/Transaction');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Inquiry = require('../models/Inquiry');
const Appointment = require('../models/Appointment');
const Favorite = require('../models/Favorite');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Review = require('../models/Review');
const Document = require('../models/Document');
const AuditLog = require('../models/AuditLog');
const SystemSetting = require('../models/SystemSetting');

const IMG_IDS = [
  'photo-1600585154340-be6161a56a0c',
  'photo-1600596542815-ffad4c1539a9',
  'photo-1600607687939-ce8a6c25118c',
  'photo-1600566753086-00f18fb6b3ea',
  'photo-1600210492486-724fe5c67fb0',
  'photo-1600047509807-ba8f99d2cdde',
  'photo-1568605114967-8130f3a36994',
  'photo-1570129477492-45c003edd2be',
  'photo-1512917774080-9991f1c4c750',
  'photo-1580587771525-78b9dba3b914',
  'photo-1613490493576-7fde63acd811',
  'photo-1564013799919-ab600027ffc6',
  'photo-1600573472550-8090b5e0745e',
  'photo-1600607687920-4e2a09cf159d',
  'photo-1502672260266-1c1ef2d93688',
  'photo-1493809842364-78817add7ffb',
  'photo-1522708323590-d24dbb6b0267',
  'photo-1560448204-e02f11c3d0e2',
  'photo-1600585154526-990dced4db0d',
  'photo-1600566753190-17f0baa2a6c3',
  'photo-1600585152220-90363fe7e115',
  'photo-1449844908441-8829872d2607',
  'photo-1560185007-cde436f6a4d0',
  'photo-1560185127-6ed189bf02f4',
];
const img = (i) => `https://images.unsplash.com/${IMG_IDS[i % IMG_IDS.length]}?auto=format&fit=crop&w=1400&q=80`;
const gallery = (start) => [0, 1, 2, 3].map((n) => ({ url: img(start + n), isCover: n === 0, caption: '' }));

const daysAgo = (n) => new Date(Date.now() - n * 86400000);
const daysAhead = (n) => new Date(Date.now() + n * 86400000);
const monthsAgo = (n, day = 5) => {
  const d = new Date();
  d.setMonth(d.getMonth() - n, day);
  d.setHours(10, 0, 0, 0);
  return d;
};
const monthsAhead = (n, day = 5) => {
  const d = new Date();
  d.setMonth(d.getMonth() + n, day);
  d.setHours(10, 0, 0, 0);
  return d;
};

const AMENITIES = {
  premium: ['Swimming Pool', 'Gymnasium', '24x7 Security', 'Covered Parking', 'Power Backup', 'Landscaped Garden', 'Clubhouse', 'High-speed Lift', 'CCTV Surveillance', 'Air Conditioning'],
  standard: ['24x7 Security', 'Covered Parking', 'Power Backup', 'High-speed Lift', 'CCTV Surveillance', 'Visitor Parking'],
  office: ['High-speed Internet', 'Central Air Conditioning', '24x7 Security', 'Power Backup', 'Conference Room', 'Covered Parking', 'Cafeteria', 'Fire Safety'],
  plot: ['Gated Community', 'Internal Roads', 'Water Connection', 'Electricity Connection'],
};

function writeDemoPdf(filename, title, lines) {
  const dir = path.join(env.uploadDir, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 56 });
    const stream = fs.createWriteStream(path.join(dir, filename));
    doc.pipe(stream);
    doc.rect(0, 0, doc.page.width, 80).fill('#0b1220');
    doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text('Property', 56, 26, { continued: true });
    doc.fillColor('#60a5fa').text('Hub');
    doc.fillColor('#94a3b8').fontSize(9).font('Helvetica').text('DEMO DOCUMENT – NOT A REAL CERTIFICATE', 56, 54);
    doc.fillColor('#0b1220').fontSize(16).font('Helvetica-Bold').text(title, 56, 112);
    doc.fillColor('#475569').fontSize(10).font('Helvetica');
    lines.forEach((line) => doc.text(line, 56, doc.y + 6, { width: doc.page.width - 112 }));
    doc.moveDown(2);
    doc.fillColor('#94a3b8').fontSize(8).text('This placeholder was generated by the PropertyHub seed script for demonstration purposes only.', 56, doc.page.height - 80, { width: doc.page.width - 112, align: 'center' });
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

async function wipe() {
  const collections = await mongoose.connection.db.collections();
  for (const c of collections) {
    if (!c.collectionName.startsWith('system.')) await c.deleteMany({});
  }
}

async function seed() {
  if (env.isProd) throw new Error('Refusing to seed a production database. Set NODE_ENV=development.');
  await connectDB();
  console.log('🧹 Clearing existing PropertyHub data...');
  await wipe();

  const PASSWORD = env.seedPassword;

  console.log('👥 Creating demo users...');
  const users = await User.create([
    {
      name: 'Ananya Rao', email: 'admin@propertyhub.dev', password: PASSWORD, role: 'superadmin', phone: '+91 98200 11001',
      isEmailVerified: true, approvalStatus: 'not_required', avatar: '', bio: 'Platform operations lead at PropertyHub.', address: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Rohan Mehta', email: 'owner@propertyhub.dev', password: PASSWORD, role: 'owner', phone: '+91 98200 11002',
      isEmailVerified: true, approvalStatus: 'approved', approvedAt: new Date(), company: 'Mehta Estates', bio: 'Property investor with a premium residential portfolio across Mumbai and Bengaluru.',
      address: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Priya Sharma', email: 'priya@propertyhub.dev', password: PASSWORD, role: 'owner', phone: '+91 98200 11003',
      isEmailVerified: true, approvalStatus: 'approved', approvedAt: new Date(), company: 'Sharma Living Spaces', bio: 'Second-generation developer focused on Pune and Chennai.',
      address: { city: 'Pune', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Aarav Kapoor', email: 'agent@propertyhub.dev', password: PASSWORD, role: 'agent', phone: '+91 98200 11004',
      isEmailVerified: true, approvalStatus: 'approved', approvedAt: new Date(), company: 'Kapoor Realty Advisors', licenseNumber: 'MH-RERA-AG-4821', experienceYears: 8, commissionRate: 3,
      bio: 'RERA-certified advisor specialising in luxury rentals and investment sales.', address: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Riya Nair', email: 'riya@propertyhub.dev', password: PASSWORD, role: 'agent', phone: '+91 98200 11005',
      isEmailVerified: true, approvalStatus: 'approved', approvedAt: new Date(), company: 'Nair & Co. Realty', licenseNumber: 'KA-RERA-AG-9912', experienceYears: 5, commissionRate: 2.5,
      bio: 'Helping families find the right home in Bengaluru and Pune.', address: { city: 'Bengaluru', state: 'Karnataka', country: 'India' },
    },
    {
      // Customers with an active lease. Local variable names keep "renter" meaning;
      // there is no Tenant role – Rental.tenant is the renter/customer field.
      name: 'Neha Verma', email: 'customer3@propertyhub.dev', password: PASSWORD, role: 'customer', phone: '+91 98200 11006',
      isEmailVerified: true, approvalStatus: 'not_required', bio: 'Product designer renting in Bandra West, Mumbai.',
      address: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Arjun Patel', email: 'customer4@propertyhub.dev', password: PASSWORD, role: 'customer', phone: '+91 98200 11007',
      isEmailVerified: true, approvalStatus: 'not_required', address: { city: 'Pune', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Sara Khan', email: 'customer@propertyhub.dev', password: PASSWORD, role: 'customer', phone: '+91 98200 11008',
      isEmailVerified: true, approvalStatus: 'not_required', address: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Dev Malhotra', email: 'customer2@propertyhub.dev', password: PASSWORD, role: 'customer', phone: '+91 98200 11009',
      isEmailVerified: true, approvalStatus: 'not_required', address: { city: 'Bengaluru', state: 'Karnataka', country: 'India' },
    },
    {
      name: 'Imran Shaikh', email: 'staff@propertyhub.dev', password: PASSWORD, role: 'staff', phone: '+91 98200 11010',
      isEmailVerified: true, approvalStatus: 'not_required', staffSkills: ['Plumbing', 'Electrical', 'General repairs'],
      address: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
    },
    {
      name: 'Vikram Singh', email: 'staff2@propertyhub.dev', password: PASSWORD, role: 'staff', phone: '+91 98200 11011',
      isEmailVerified: true, approvalStatus: 'not_required', staffSkills: ['HVAC', 'Appliances', 'Pest control'],
      address: { city: 'Pune', state: 'Maharashtra', country: 'India' },
    },
  ]);
  const [admin, owner1, owner2, agent1, agent2, renter1, renter2, customer1, customer2, staff1, staff2] = users;

  console.log('🏠 Creating properties...');
  const propertyData = [
    {
      title: 'Skyline 3 BHK Apartment in Bandra West', type: 'apartment', category: 'rent', owner: owner1, agent: agent1,
      rent: 85000, deposit: 170000, maintenanceCharge: 6500, area: 1450, bedrooms: 3, bathrooms: 3, balconies: 2, floorNumber: 14, totalFloors: 22, yearBuilt: 2021,
      furnishing: 'semi_furnished', parking: 2, petFriendly: true, amenities: AMENITIES.premium, featured: true, trending: true, availability: 'occupied',
      address: { line1: 'Celestia Tower, 14th Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', zip: '400050', landmark: 'Near Bandra Talkies' },
      coordinates: [72.8295, 19.0596], views: 2480, imageStart: 0,
      description: 'An impeccably designed 3 BHK residence on the 14th floor with sweeping city and sea-breeze views. Floor-to-ceiling windows, Italian marble flooring, a modular kitchen and a wrap-around balcony make this a rare Bandra offering. The building offers a rooftop infinity pool, residents\' lounge and concierge services.',
      nearby: [{ name: 'St. Andrew\'s College', type: 'school', distanceKm: 0.8 }, { name: 'Lilavati Hospital', type: 'hospital', distanceKm: 1.6 }, { name: 'Bandra Station', type: 'transport', distanceKm: 1.2 }, { name: 'Linking Road Market', type: 'shopping', distanceKm: 0.5 }],
    },
    {
      title: 'Sunlit 2 BHK in Powai with Lake View', type: 'apartment', category: 'rent', owner: owner1, agent: agent2,
      rent: 52000, deposit: 104000, maintenanceCharge: 4200, area: 1050, bedrooms: 2, bathrooms: 2, balconies: 1, floorNumber: 8, totalFloors: 18, yearBuilt: 2019,
      furnishing: 'fully_furnished', parking: 1, petFriendly: true, amenities: AMENITIES.standard, featured: true, trending: false, availability: 'available',
      address: { line1: 'Lake Vista, Hiranandani Gardens, Powai', city: 'Mumbai', state: 'Maharashtra', zip: '400076', landmark: 'Opposite Powai Lake promenade' },
      coordinates: [72.9051, 19.1197], views: 1890, imageStart: 4,
      description: 'Wake up to unobstructed lake views in this bright, fully furnished 2 BHK. The home features a contemporary kitchen, built-in wardrobes, split ACs throughout and a private balcony overlooking the promenade. Ideal for a couple or small family seeking a quiet, green neighbourhood with quick access to the business district.',
      nearby: [{ name: 'Hiranandani Foundation School', type: 'school', distanceKm: 0.6 }, { name: 'Dr. L. H. Hiranandani Hospital', type: 'hospital', distanceKm: 1.1 }, { name: 'Powai Bus Depot', type: 'transport', distanceKm: 0.9 }, { name: 'Galleria Shopping Centre', type: 'shopping', distanceKm: 0.7 }],
    },
    {
      title: 'Modern 4 BHK Villa in Baner', type: 'villa', category: 'rent', owner: owner2, agent: agent1,
      rent: 75000, deposit: 150000, maintenanceCharge: 5000, area: 2800, bedrooms: 4, bathrooms: 4, balconies: 3, floorNumber: 0, totalFloors: 2, yearBuilt: 2020,
      furnishing: 'semi_furnished', parking: 3, petFriendly: true, amenities: AMENITIES.premium, featured: true, trending: true, availability: 'occupied',
      address: { line1: 'Villa 7, Palm Grove, Baner', city: 'Pune', state: 'Maharashtra', zip: '411045', landmark: 'Near Baner Balewadi Stadium' },
      coordinates: [73.7868, 18.5590], views: 1650, imageStart: 8,
      description: 'A private four-bedroom villa in a gated enclave of just twelve homes. Enjoy a landscaped private garden, double-height living room, chef\'s kitchen and a terrace for entertaining. The community includes a shared pool, clubhouse and 24x7 security, minutes from Baner\'s cafés and the Mumbai-Bengaluru highway.',
      nearby: [{ name: 'Vibgyor High School', type: 'school', distanceKm: 1.4 }, { name: 'Jupiter Hospital', type: 'hospital', distanceKm: 2.1 }, { name: 'Baner Road Bus Stop', type: 'transport', distanceKm: 0.5 }, { name: 'Westend Mall', type: 'shopping', distanceKm: 1.8 }],
    },
    {
      title: 'Elegant 3 BHK in Kharadi', type: 'apartment', category: 'rent', owner: owner2, agent: agent2,
      rent: 38000, deposit: 76000, maintenanceCharge: 3000, area: 1250, bedrooms: 3, bathrooms: 2, balconies: 2, floorNumber: 11, totalFloors: 19, yearBuilt: 2022,
      furnishing: 'unfurnished', parking: 1, petFriendly: false, amenities: AMENITIES.standard, featured: false, trending: true, availability: 'available',
      address: { line1: 'Riverdale Residency, Kharadi', city: 'Pune', state: 'Maharashtra', zip: '411014', landmark: 'Near EON IT Park' },
      coordinates: [73.9475, 18.5515], views: 1320, imageStart: 12,
      description: 'A brand-new 3 BHK in one of Pune\'s fastest-growing IT corridors. Efficient layout with cross ventilation, a large living-dining area and two balconies. Walk to EON and World Trade Center offices; the building offers a gym, jogging track and covered parking.',
      nearby: [{ name: 'Victorious Kidss Educares', type: 'school', distanceKm: 1.9 }, { name: 'Columbia Asia Hospital', type: 'hospital', distanceKm: 2.4 }, { name: 'Kharadi Bypass', type: 'transport', distanceKm: 0.8 }, { name: 'Phoenix Marketcity', type: 'shopping', distanceKm: 3.1 }],
    },
    {
      title: 'Premium 2 BHK in Whitefield', type: 'apartment', category: 'rent', owner: owner1, agent: agent1,
      rent: 32000, deposit: 64000, maintenanceCharge: 2800, area: 1100, bedrooms: 2, bathrooms: 2, balconies: 1, floorNumber: 6, totalFloors: 14, yearBuilt: 2018,
      furnishing: 'fully_furnished', parking: 1, petFriendly: true, amenities: AMENITIES.standard, featured: false, trending: false, availability: 'available',
      address: { line1: 'Palm Meadows, Whitefield Main Road', city: 'Bengaluru', state: 'Karnataka', zip: '560066', landmark: 'Near Phoenix Mall of Asia' },
      coordinates: [77.75, 12.9698], views: 1120, imageStart: 16,
      description: 'Fully furnished and move-in ready, this 2 BHK is perfect for IT professionals. Includes beds, sofas, dining, washing machine, refrigerator and ACs. The gated community has a pool, gym and children\'s play area, with easy access to ITPL and Whitefield metro.',
      nearby: [{ name: 'Vydehi Institute', type: 'hospital', distanceKm: 1.7 }, { name: 'The International School Bangalore', type: 'school', distanceKm: 2.6 }, { name: 'Whitefield Metro', type: 'transport', distanceKm: 1.1 }, { name: 'Phoenix Mall of Asia', type: 'shopping', distanceKm: 1.4 }],
    },
    {
      title: 'Luxury 4 BHK Villa in Koramangala', type: 'villa', category: 'sale', owner: owner2, agent: agent1,
      price: 38500000, area: 3600, bedrooms: 4, bathrooms: 5, balconies: 3, floorNumber: 0, totalFloors: 3, yearBuilt: 2019,
      furnishing: 'fully_furnished', parking: 3, petFriendly: true, amenities: AMENITIES.premium, featured: true, trending: true, availability: 'available',
      address: { line1: '5th Block, Koramangala', city: 'Bengaluru', state: 'Karnataka', zip: '560095', landmark: 'Near Forum Mall' },
      coordinates: [77.6245, 12.9352], views: 3210, imageStart: 10,
      description: 'An architectural statement in the heart of Koramangala. This triplex villa offers a private elevator, home theatre, landscaped terrace garden and a two-car garage. Premium fittings throughout, with a solar water system and rainwater harvesting. A turnkey luxury residence in Bengaluru\'s most connected neighbourhood.',
      nearby: [{ name: 'National Public School', type: 'school', distanceKm: 0.9 }, { name: 'St. John\'s Medical College', type: 'hospital', distanceKm: 2.2 }, { name: 'Koramangala Bus Stand', type: 'transport', distanceKm: 0.6 }, { name: 'Forum Mall', type: 'shopping', distanceKm: 0.8 }],
    },
    {
      title: 'Contemporary 3 BHK in Gurugram', type: 'apartment', category: 'sale', owner: owner1, agent: agent2,
      price: 21500000, area: 1850, bedrooms: 3, bathrooms: 3, balconies: 2, floorNumber: 18, totalFloors: 28, yearBuilt: 2022,
      furnishing: 'semi_furnished', parking: 2, petFriendly: true, amenities: AMENITIES.premium, featured: true, trending: false, availability: 'available',
      address: { line1: 'M3M Golf Estate, Sector 65', city: 'Gurugram', state: 'Haryana', zip: '122102', landmark: 'Near Golf Course Extension Road' },
      coordinates: [77.0266, 28.4595], views: 2760, imageStart: 14,
      description: 'A high-floor 3 BHK with golf-course views in a resort-style community. The apartment features a large living room, imported wooden flooring in bedrooms, and a balcony that opens to the greens. Residents enjoy a 9-hole golf course, spa, indoor pool and concierge services.',
      nearby: [{ name: 'DPS International', type: 'school', distanceKm: 1.8 }, { name: 'Medanta Hospital', type: 'hospital', distanceKm: 4.2 }, { name: 'Sector 55 Rapid Metro', type: 'transport', distanceKm: 2.5 }, { name: 'M3M Plaza', type: 'shopping', distanceKm: 1.1 }],
    },
    {
      title: 'Spacious 3 BHK in Gachibowli', type: 'apartment', category: 'rent', owner: owner2, agent: agent1,
      rent: 28000, deposit: 56000, maintenanceCharge: 2200, area: 1400, bedrooms: 3, bathrooms: 2, balconies: 2, floorNumber: 4, totalFloors: 12, yearBuilt: 2017,
      furnishing: 'semi_furnished', parking: 1, petFriendly: false, amenities: AMENITIES.standard, featured: false, trending: false, availability: 'available',
      address: { line1: 'Aparna Cyber Life, Gachibowli', city: 'Hyderabad', state: 'Telangana', zip: '500032', landmark: 'Near Wipro Circle' },
      coordinates: [78.3489, 17.4401], views: 980, imageStart: 18,
      description: 'Well-maintained 3 BHK in a family-friendly gated community. Includes modular kitchen, wardrobes and covered parking. Close to the Financial District, DLF Cyber City and ORR access. Community amenities include a clubhouse, pool and gym.',
      nearby: [{ name: 'Oakridge International', type: 'school', distanceKm: 1.6 }, { name: 'Continental Hospital', type: 'hospital', distanceKm: 2.8 }, { name: 'HITEC City MMTS', type: 'transport', distanceKm: 3.4 }, { name: 'Sarath City Capital Mall', type: 'shopping', distanceKm: 4.1 }],
    },
    {
      title: 'Sea-facing 3 BHK in Worli', type: 'apartment', category: 'sale', owner: owner1, agent: agent1,
      price: 62000000, area: 2100, bedrooms: 3, bathrooms: 3, balconies: 2, floorNumber: 31, totalFloors: 45, yearBuilt: 2023,
      furnishing: 'unfurnished', parking: 2, petFriendly: true, amenities: AMENITIES.premium, featured: false, trending: true, availability: 'available',
      address: { line1: 'Ocean Heights, Worli Sea Face', city: 'Mumbai', state: 'Maharashtra', zip: '400018', landmark: 'Worli Sea Face promenade' },
      coordinates: [72.8119, 19.0176], views: 4100, imageStart: 3,
      description: 'An ultra-premium sea-facing residence on the 31st floor with uninterrupted views of the Arabian Sea and the Bandra-Worli Sea Link. The apartment offers a private foyer, large living and dining areas, a designer kitchen and a master suite with a walk-in closet. Building amenities include a sky lounge, infinity pool and valet parking.',
      nearby: [{ name: 'Dhirubhai Ambani International School', type: 'school', distanceKm: 3.2 }, { name: 'P. D. Hinduja Hospital', type: 'hospital', distanceKm: 1.9 }, { name: 'Worli Sea Link', type: 'transport', distanceKm: 0.9 }, { name: 'Atria Mall', type: 'shopping', distanceKm: 1.2 }],
    },
    {
      title: 'Independent 4 BHK Bungalow in Adyar', type: 'bungalow', category: 'sale', owner: owner2, agent: agent2,
      price: 27500000, area: 3000, bedrooms: 4, bathrooms: 4, balconies: 2, floorNumber: 0, totalFloors: 2, yearBuilt: 2012,
      furnishing: 'semi_furnished', parking: 2, petFriendly: true, amenities: AMENITIES.standard, featured: false, trending: false, availability: 'available',
      address: { line1: 'Kasturba Nagar, Adyar', city: 'Chennai', state: 'Tamil Nadu', zip: '600020', landmark: 'Near Adyar Signal' },
      coordinates: [80.2570, 13.0067], views: 1450, imageStart: 6,
      description: 'A rare independent bungalow on a 4,000 sqft plot in prime Adyar. Four spacious bedrooms, a traditional courtyard, a pooja room and a large terrace. Mature trees and a private garden create a calm retreat while being minutes from schools, beaches and the IT corridor.',
      nearby: [{ name: 'Sishya School', type: 'school', distanceKm: 1.1 }, { name: 'Fortis Malar Hospital', type: 'hospital', distanceKm: 1.4 }, { name: 'Adyar Bus Terminus', type: 'transport', distanceKm: 0.8 }, { name: 'Express Avenue Mall', type: 'shopping', distanceKm: 5.2 }],
    },
    {
      title: 'Grade-A Office Space in Cyber City', type: 'office', category: 'commercial', owner: owner1, agent: agent1,
      rent: 145000, deposit: 435000, maintenanceCharge: 12000, area: 3200, bedrooms: 0, bathrooms: 2, balconies: 0, floorNumber: 9, totalFloors: 18, yearBuilt: 2018,
      furnishing: 'fully_furnished', parking: 4, petFriendly: false, amenities: AMENITIES.office, featured: false, trending: false, availability: 'available',
      address: { line1: 'Tower B, Cyber Hub, DLF Cyber City', city: 'Gurugram', state: 'Haryana', zip: '122002', landmark: 'Above Cyber Hub amphitheatre' },
      coordinates: [77.0878, 28.4949], views: 870, imageStart: 22,
      description: 'Fully fitted Grade-A office with 42 workstations, three cabins, a boardroom and a pantry. Plug-and-play with leased-line internet, central AC and 100% power backup. Located in Cyber Hub with metro connectivity and F&B at the doorstep. Ideal for a growing tech or consulting team.',
      nearby: [{ name: 'Cyber City Rapid Metro', type: 'transport', distanceKm: 0.3 }, { name: 'Medanta Hospital', type: 'hospital', distanceKm: 6.4 }, { name: 'Shri Ram School', type: 'school', distanceKm: 3.1 }, { name: 'Cyber Hub', type: 'shopping', distanceKm: 0.1 }],
    },
    {
      title: 'Retail Showroom on Baner Road', type: 'commercial', category: 'commercial', owner: owner2, agent: agent2,
      rent: 90000, deposit: 270000, maintenanceCharge: 4000, area: 1800, bedrooms: 0, bathrooms: 2, balconies: 0, floorNumber: 0, totalFloors: 3, yearBuilt: 2016,
      furnishing: 'unfurnished', parking: 3, petFriendly: false, amenities: ['24x7 Security', 'Power Backup', 'Street Frontage', 'Customer Parking', 'CCTV Surveillance'], featured: false, trending: false, availability: 'available',
      address: { line1: 'Ground Floor, Sunrise Plaza, Baner Road', city: 'Pune', state: 'Maharashtra', zip: '411045', landmark: 'Opposite Baner Telephone Exchange' },
      coordinates: [73.7800, 18.5600], views: 640, imageStart: 20,
      description: 'High-visibility ground-floor showroom with 45 feet of main-road frontage in Baner. Suitable for a flagship store, clinic or café. Includes a mezzanine, washrooms, three parking bays and signage rights. Footfall-heavy location surrounded by premium residential towers.',
      nearby: [{ name: 'Baner Road Bus Stop', type: 'transport', distanceKm: 0.1 }, { name: 'Jupiter Hospital', type: 'hospital', distanceKm: 1.7 }, { name: 'Vibgyor High School', type: 'school', distanceKm: 1.2 }, { name: 'Westend Mall', type: 'shopping', distanceKm: 2.3 }],
    },
    {
      title: 'Residential Plot in Hinjewadi Phase 2', type: 'plot', category: 'sale', owner: owner1, agent: agent2,
      price: 9500000, area: 2400, bedrooms: 0, bathrooms: 0, balconies: 0, floorNumber: 0, totalFloors: 0,
      furnishing: 'unfurnished', parking: 0, petFriendly: false, amenities: AMENITIES.plot, featured: false, trending: false, availability: 'available',
      address: { line1: 'Survey 44, Hinjewadi Phase 2', city: 'Pune', state: 'Maharashtra', zip: '411057', landmark: 'Near Blue Ridge Township' },
      coordinates: [73.7270, 18.5980], views: 760, imageStart: 21,
      description: 'Clear-title NA plot in a gated plotted development with internal roads, street lighting and underground utilities. Walking distance to Hinjewadi IT Park Phase 2 and the upcoming metro line. Ideal for a custom home or long-term land investment.',
      nearby: [{ name: 'Blue Ridge Public School', type: 'school', distanceKm: 1.3 }, { name: 'Ruby Hall Clinic', type: 'hospital', distanceKm: 4.5 }, { name: 'Hinjewadi Phase 2 Metro', type: 'transport', distanceKm: 0.7 }, { name: 'Xion Mall', type: 'shopping', distanceKm: 2.9 }],
    },
    {
      title: 'Cozy 1 BHK in Indiranagar', type: 'apartment', category: 'rent', owner: owner2, agent: agent1,
      rent: 24000, deposit: 48000, maintenanceCharge: 1500, area: 650, bedrooms: 1, bathrooms: 1, balconies: 1, floorNumber: 2, totalFloors: 4, yearBuilt: 2015,
      furnishing: 'fully_furnished', parking: 1, petFriendly: true, amenities: ['Power Backup', 'Covered Parking', 'CCTV Surveillance', 'Wi-Fi Ready', 'Pet Friendly'], featured: false, trending: false, availability: 'available',
      address: { line1: '12th Main, Indiranagar', city: 'Bengaluru', state: 'Karnataka', zip: '560038', landmark: 'Near 100 Feet Road' },
      coordinates: [77.6245, 12.9784], views: 1580, imageStart: 15,
      description: 'A charming furnished 1 BHK in the heart of Indiranagar, steps from cafés, boutiques and the metro. Recently renovated with a compact modular kitchen, AC, washing machine and a private balcony. Perfect for a young professional who values walkability.',
      nearby: [{ name: 'National Public School', type: 'school', distanceKm: 1.2 }, { name: 'Manipal Hospital', type: 'hospital', distanceKm: 2.1 }, { name: 'Indiranagar Metro', type: 'transport', distanceKm: 0.4 }, { name: '100 Feet Road', type: 'shopping', distanceKm: 0.2 }],
    },
    {
      title: 'Penthouse in Jubilee Hills', type: 'apartment', category: 'sale', owner: owner2, agent: agent2,
      price: 45000000, area: 4200, bedrooms: 5, bathrooms: 5, balconies: 4, floorNumber: 12, totalFloors: 12, yearBuilt: 2021,
      furnishing: 'fully_furnished', parking: 4, petFriendly: true, amenities: AMENITIES.premium, featured: false, trending: true, availability: 'available',
      address: { line1: 'Road No. 36, Jubilee Hills', city: 'Hyderabad', state: 'Telangana', zip: '500033', landmark: 'Near Jubilee Hills Check Post' },
      coordinates: [78.4107, 17.4325], views: 2210, imageStart: 17,
      description: 'A duplex penthouse with a private plunge pool and a 1,200 sqft terrace overlooking the city skyline. Five en-suite bedrooms, a home office, private lift access and imported Italian fittings. Located in Hyderabad\'s most prestigious address, minutes from the financial district.',
      nearby: [{ name: 'Chirec International', type: 'school', distanceKm: 2.2 }, { name: 'Apollo Hospitals', type: 'hospital', distanceKm: 1.8 }, { name: 'Jubilee Hills Check Post Metro', type: 'transport', distanceKm: 0.6 }, { name: 'Inorbit Mall', type: 'shopping', distanceKm: 4.0 }],
    },
    {
      title: 'Garden-facing 2 BHK in Andheri West', type: 'apartment', category: 'rent', owner: owner1, agent: agent2,
      rent: 44000, deposit: 88000, maintenanceCharge: 3200, area: 980, bedrooms: 2, bathrooms: 2, balconies: 1, floorNumber: 3, totalFloors: 12, yearBuilt: 2020,
      furnishing: 'semi_furnished', parking: 1, petFriendly: true, amenities: AMENITIES.standard, featured: false, trending: true, availability: 'available',
      address: { line1: 'Green Meadows, Versova Road, Andheri West', city: 'Mumbai', state: 'Maharashtra', zip: '400061', landmark: 'Near Versova Metro' },
      coordinates: [72.7804, 19.1217], views: 1240, imageStart: 1,
      description: 'A quiet garden-facing 2 BHK with a sunlit living room, modular kitchen and a balcony overlooking landscaped greens. Semi-furnished with wardrobes and ACs, in a well-maintained building close to Versova metro, cafés and the beach.',
      nearby: [{ name: 'Jamnabai Narsee School', type: 'school', distanceKm: 1.1 }, { name: 'Kokilaben Hospital', type: 'hospital', distanceKm: 2.3 }, { name: 'Versova Metro', type: 'transport', distanceKm: 0.6 }, { name: 'Fun Republic Mall', type: 'shopping', distanceKm: 1.7 }],
    },
    {
      title: 'New Launch 3 BHK in Hinjewadi Phase 1', type: 'apartment', category: 'sale', owner: owner2, agent: agent1,
      price: 12800000, area: 1620, bedrooms: 3, bathrooms: 3, balconies: 2, floorNumber: 9, totalFloors: 16, yearBuilt: 2024,
      furnishing: 'unfurnished', parking: 2, petFriendly: true, amenities: AMENITIES.premium, featured: true, trending: false, availability: 'available',
      address: { line1: 'Blue Ridge Phase 1, Hinjewadi', city: 'Pune', state: 'Maharashtra', zip: '411057', landmark: 'Near Rajiv Gandhi Infotech Park' },
      coordinates: [73.7314, 18.5917], views: 1860, imageStart: 13,
      description: 'A fresh launch with efficient 3 BHK layouts, wide windows and a deck balcony facing the hills. The township includes a clubhouse, pool, gym and a dedicated co-working lounge, with Hinjewadi IT Park a short walk away.',
      nearby: [{ name: 'Blue Ridge Public School', type: 'school', distanceKm: 0.9 }, { name: 'Ruby Hall Clinic', type: 'hospital', distanceKm: 3.8 }, { name: 'Hinjewadi Phase 1 Metro', type: 'transport', distanceKm: 1.2 }, { name: 'Xion Mall', type: 'shopping', distanceKm: 2.1 }],
    },
    {
      title: 'Boutique 1 BHK in Koramangala 5th Block', type: 'apartment', category: 'rent', owner: owner1, agent: agent2,
      rent: 29000, deposit: 58000, maintenanceCharge: 2000, area: 720, bedrooms: 1, bathrooms: 1, balconies: 1, floorNumber: 1, totalFloors: 5, yearBuilt: 2019,
      furnishing: 'fully_furnished', parking: 1, petFriendly: false, amenities: ['24x7 Security', 'Power Backup', 'CCTV Surveillance', 'Wi-Fi Ready'], featured: false, trending: true, availability: 'available',
      address: { line1: '80 Feet Road, Koramangala 5th Block', city: 'Bengaluru', state: 'Karnataka', zip: '560095', landmark: 'Above Third Wave Coffee' },
      coordinates: [77.6370, 12.9345], views: 1420, imageStart: 11,
      description: 'A move-in ready, thoughtfully designed 1 BHK on a lively Koramangala street. Includes a queen bed, work desk, modular kitchenette, AC and washing machine. Ideal for a single professional who wants cafés and gyms at the doorstep.',
      nearby: [{ name: 'National Public School', type: 'school', distanceKm: 1.4 }, { name: 'St. John\'s Medical College', type: 'hospital', distanceKm: 2.0 }, { name: 'Koramangala Bus Stand', type: 'transport', distanceKm: 0.4 }, { name: 'Forum Mall', type: 'shopping', distanceKm: 1.5 }],
    },
    {
      title: 'Serviced Studio near Indiranagar Metro', type: 'apartment', category: 'rent', owner: owner2, agent: agent1,
      rent: 21000, deposit: 42000, maintenanceCharge: 1800, area: 520, bedrooms: 1, bathrooms: 1, balconies: 0, floorNumber: 4, totalFloors: 6, yearBuilt: 2021,
      furnishing: 'fully_furnished', parking: 0, petFriendly: false, amenities: ['24x7 Security', 'Power Backup', 'High-speed Lift', 'CCTV Surveillance', 'Housekeeping'], featured: false, trending: true, availability: 'available',
      address: { line1: '100 Feet Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', zip: '560038', landmark: 'Next to Indiranagar Metro Exit A' },
      coordinates: [77.6412, 12.9719], views: 980, imageStart: 16,
      description: 'A compact serviced studio with weekly housekeeping, high-speed internet and flexible 11-month terms. Perfect for a bachelor or short-term assignment, with the metro, restaurants and co-working spaces within a two-minute walk.',
      nearby: [{ name: 'Indiranagar Metro', type: 'transport', distanceKm: 0.2 }, { name: 'Manipal Hospital', type: 'hospital', distanceKm: 2.4 }, { name: 'Bishop Cotton Boys School', type: 'school', distanceKm: 1.6 }, { name: '100 Feet Road', type: 'shopping', distanceKm: 0.1 }],
    },
    {
      title: 'Family Home in Jayanagar 4th Block', type: 'house', category: 'sale', owner: owner1, agent: agent1,
      price: 19800000, area: 2600, bedrooms: 4, bathrooms: 4, balconies: 2, floorNumber: 0, totalFloors: 2, yearBuilt: 2014,
      furnishing: 'semi_furnished', parking: 2, petFriendly: true, amenities: AMENITIES.standard, featured: false, trending: false, availability: 'available',
      address: { line1: '4th Block, Jayanagar', city: 'Bengaluru', state: 'Karnataka', zip: '560011', landmark: 'Near Jayanagar 4th Block Shopping Complex' },
      coordinates: [77.5823, 12.9259], views: 1620, imageStart: 5,
      description: 'A well-built independent home on a quiet Jayanagar street with a private sit-out, spacious bedrooms and a terrace. Mature trees, proximity to parks and the neighbourhood\'s renowned schools make it a strong family choice.',
      nearby: [{ name: 'National High School', type: 'school', distanceKm: 0.7 }, { name: 'Apollo Hospital', type: 'hospital', distanceKm: 2.8 }, { name: 'Jayanagar Metro', type: 'transport', distanceKm: 1.0 }, { name: '4th Block Shopping Complex', type: 'shopping', distanceKm: 0.5 }],
    },
    {
      title: 'Waterfront 3 BHK in Adyar', type: 'apartment', category: 'rent', owner: owner2, agent: agent2,
      rent: 48000, deposit: 96000, maintenanceCharge: 3600, area: 1520, bedrooms: 3, bathrooms: 3, balconies: 2, floorNumber: 7, totalFloors: 11, yearBuilt: 2018,
      furnishing: 'semi_furnished', parking: 2, petFriendly: true, amenities: AMENITIES.premium, featured: false, trending: true, availability: 'available',
      address: { line1: 'Besant Nagar Road, Adyar', city: 'Chennai', state: 'Tamil Nadu', zip: '600020', landmark: 'Near Adyar River bridge' },
      coordinates: [80.2643, 13.0010], views: 1180, imageStart: 7,
      description: 'A bright 3 BHK with water views, cross ventilation and a spacious balcony. The residence offers a pool, gym and landscaped garden, with Besant Nagar beach and the Adyar IT corridor both within easy reach.',
      nearby: [{ name: 'Sishya School', type: 'school', distanceKm: 1.3 }, { name: 'Fortis Malar Hospital', type: 'hospital', distanceKm: 1.7 }, { name: 'Adyar Bus Terminus', type: 'transport', distanceKm: 0.9 }, { name: 'Express Avenue Mall', type: 'shopping', distanceKm: 4.8 }],
    },
    {
      title: 'Co-working Space in Velachery', type: 'office', category: 'commercial', owner: owner1, agent: agent2,
      rent: 62000, deposit: 186000, maintenanceCharge: 5000, area: 2100, bedrooms: 0, bathrooms: 3, balconies: 0, floorNumber: 2, totalFloors: 5, yearBuilt: 2020,
      furnishing: 'fully_furnished', parking: 3, petFriendly: false, amenities: AMENITIES.office, featured: false, trending: false, availability: 'available',
      address: { line1: '100 Feet Road, Velachery', city: 'Chennai', state: 'Tamil Nadu', zip: '600042', landmark: 'Near Velachery Metro' },
      coordinates: [80.2207, 12.9778], views: 710, imageStart: 22,
      description: 'A ready-to-run co-working floor with 36 desks, two meeting rooms, a pantry and a reception area. Leased-line internet, central AC and power backup included. Metro connectivity and a dense tech catchment make it easy to fill.',
      nearby: [{ name: 'Velachery Metro', type: 'transport', distanceKm: 0.3 }, { name: 'Global Hospital', type: 'hospital', distanceKm: 1.9 }, { name: 'DAV School', type: 'school', distanceKm: 1.1 }, { name: 'Phoenix Mall', type: 'shopping', distanceKm: 2.4 }],
    },
    {
      title: 'Corner Plot in Jubilee Hills', type: 'plot', category: 'sale', owner: owner2, agent: agent1,
      price: 32000000, area: 3600, bedrooms: 0, bathrooms: 0, balconies: 0, floorNumber: 0, totalFloors: 0,
      furnishing: 'unfurnished', parking: 0, petFriendly: false, amenities: AMENITIES.plot, featured: false, trending: false, availability: 'available',
      address: { line1: 'Road No. 42, Jubilee Hills', city: 'Hyderabad', state: 'Telangana', zip: '500033', landmark: 'Near Jubilee Hills Check Post' },
      coordinates: [78.3998, 17.4301], views: 890, imageStart: 21,
      description: 'A premium corner plot on a wide Jubilee Hills road with excellent frontage and clear title. Water, electricity and underground drainage are connected. A rare opportunity to build a custom home in Hyderabad\'s most sought-after neighbourhood.',
      nearby: [{ name: 'Chirec International', type: 'school', distanceKm: 1.8 }, { name: 'Apollo Hospitals', type: 'hospital', distanceKm: 2.1 }, { name: 'Jubilee Hills Check Post Metro', type: 'transport', distanceKm: 0.8 }, { name: 'Inorbit Mall', type: 'shopping', distanceKm: 3.6 }],
    },
    {
      title: 'Furnished 2 BHK in Gachibowli', type: 'apartment', category: 'rent', owner: owner1, agent: agent2,
      rent: 34000, deposit: 68000, maintenanceCharge: 2600, area: 1180, bedrooms: 2, bathrooms: 2, balconies: 1, floorNumber: 12, totalFloors: 20, yearBuilt: 2022,
      furnishing: 'fully_furnished', parking: 1, petFriendly: true, amenities: AMENITIES.standard, featured: false, trending: true, availability: 'available',
      address: { line1: 'Financial District, Gachibowli', city: 'Hyderabad', state: 'Telangana', zip: '500032', landmark: 'Near Wipro Circle' },
      coordinates: [78.3578, 17.4380], views: 1310, imageStart: 9,
      description: 'A high-floor furnished home with city views, a modular kitchen and a comfortable work-from-home corner. Walking distance to the Financial District, schools and the Outer Ring Road, with a pool and gym in the community.',
      nearby: [{ name: 'Oakridge International', type: 'school', distanceKm: 1.5 }, { name: 'Continental Hospital', type: 'hospital', distanceKm: 2.6 }, { name: 'HITEC City MMTS', type: 'transport', distanceKm: 3.1 }, { name: 'Sarath City Capital Mall', type: 'shopping', distanceKm: 3.9 }],
    },
    {
      title: 'Heritage 4 BHK Bungalow in Bandra', type: 'bungalow', category: 'sale', owner: owner2, agent: agent1,
      price: 89000000, area: 4100, bedrooms: 4, bathrooms: 5, balconies: 3, floorNumber: 0, totalFloors: 2, yearBuilt: 2008,
      furnishing: 'semi_furnished', parking: 3, petFriendly: true, amenities: AMENITIES.premium, featured: true, trending: false, availability: 'available',
      address: { line1: 'Pali Hill, Bandra West', city: 'Mumbai', state: 'Maharashtra', zip: '400050', landmark: 'Near Pali Hill Village' },
      coordinates: [72.8221, 19.0733], views: 3520, imageStart: 6,
      description: 'A characterful bungalow on a leafy Pali Hill lane with arched verandahs, a courtyard garden and four generous en-suite bedrooms. Recently updated kitchen and bathrooms while retaining original details. Private, quiet and minutes from Bandra\'s best schools and cafés.',
      nearby: [{ name: 'St. Andrew\'s College', type: 'school', distanceKm: 1.2 }, { name: 'Lilavati Hospital', type: 'hospital', distanceKm: 1.8 }, { name: 'Bandra Station', type: 'transport', distanceKm: 2.1 }, { name: 'Linking Road Market', type: 'shopping', distanceKm: 1.4 }],
    },
    {
      title: 'Luxury Retail Bay in Worli', type: 'commercial', category: 'commercial', owner: owner1, agent: agent2,
      rent: 180000, deposit: 540000, maintenanceCharge: 9000, area: 2400, bedrooms: 0, bathrooms: 2, balconies: 0, floorNumber: 0, totalFloors: 4, yearBuilt: 2023,
      furnishing: 'unfurnished', parking: 4, petFriendly: false, amenities: ['24x7 Security', 'Power Backup', 'Street Frontage', 'Customer Parking', 'CCTV Surveillance', 'High-speed Lift'], featured: false, trending: false, availability: 'available',
      address: { line1: 'Worli Sea Face Road', city: 'Mumbai', state: 'Maharashtra', zip: '400018', landmark: 'Near Worli Sea Face promenade' },
      coordinates: [72.8127, 19.0164], views: 760, imageStart: 20,
      description: 'A high-visibility double-height retail bay on Worli Sea Face with floor-to-ceiling glazing and signage rights. Suitable for a flagship brand, gallery or premium dining concept in one of Mumbai\'s affluent catchments.',
      nearby: [{ name: 'Dhirubhai Ambani International School', type: 'school', distanceKm: 3.0 }, { name: 'P. D. Hinduja Hospital', type: 'hospital', distanceKm: 1.7 }, { name: 'Worli Sea Link', type: 'transport', distanceKm: 1.0 }, { name: 'Atria Mall', type: 'shopping', distanceKm: 1.1 }],
    },
    {
      title: 'Smart 2 BHK in Noida Sector 62', type: 'apartment', category: 'rent', owner: owner2, agent: agent1,
      rent: 26000, deposit: 52000, maintenanceCharge: 2200, area: 1090, bedrooms: 2, bathrooms: 2, balconies: 1, floorNumber: 10, totalFloors: 18, yearBuilt: 2021,
      furnishing: 'fully_furnished', parking: 1, petFriendly: true, amenities: AMENITIES.standard, featured: false, trending: true, availability: 'available',
      address: { line1: 'Sector 62, Noida', city: 'Noida', state: 'Uttar Pradesh', zip: '201309', landmark: 'Near Noida Electronic City Metro' },
      coordinates: [77.3598, 28.6245], views: 1060, imageStart: 19,
      description: 'A smart, furnished 2 BHK with home automation, a modular kitchen and a balcony facing the green belt. The gated community offers a gym, pool and co-working lounge, with the metro and IT offices close by.',
      nearby: [{ name: 'DPS Sector 62', type: 'school', distanceKm: 1.2 }, { name: 'Fortis Hospital', type: 'hospital', distanceKm: 2.7 }, { name: 'Noida Electronic City Metro', type: 'transport', distanceKm: 0.7 }, { name: 'World Trade Mall', type: 'shopping', distanceKm: 1.9 }],
    },
  ];

  // Nationwide coverage: PG / co-living listings in every Indian state and UT,
  // plus one conventional rental per state (generated deterministically).
  propertyData.push(...generateIndiaListings(owner1, owner2, agent1, agent2));
  // Supplemental nationwide catalog: Gujarat has the deepest inventory,
  // with every requested property type available for rent, sale or lease.
  propertyData.push(...generateCatalogListings(owner1, owner2, agent1));
  // Girls-only PG / co-living rooms across India, with Gujarat heavily represented.
  propertyData.push(...generateGirlsPgListings(owner1, owner2, agent1, agent2));

  const properties = [];
  for (let i = 0; i < propertyData.length; i += 1) {
    const d = propertyData[i];
    const propertyId = `PH-DEMO${String(i + 1).padStart(2, '0')}`;
    const baseSlug = slugify(d.title);
    const property = await Property.create({
      propertyId,
      source: {
        provider: 'seed',
        label: 'Demo catalog listing',
        verified: false,
        note: 'Demonstration listing for exploring PropertyHub. Confirm availability and price before booking.',
      },
      title: d.title,
      slug: `${baseSlug}-g${String(i + 1).padStart(3, '0')}`,
      description: d.description,
      type: d.type,
      category: d.category,
      status: 'approved',
      availability: d.availability || 'available',
      price: d.price || 0,
      rent: d.rent || 0,
      deposit: d.deposit || 0,
      maintenanceCharge: d.maintenanceCharge || 0,
      serviceCharge: d.category === 'rent' ? 499 : 0,
      area: d.area,
      areaUnit: 'sqft',
      bedrooms: d.bedrooms,
      bathrooms: d.bathrooms,
      balconies: d.balconies || 0,
      floorNumber: d.floorNumber || 0,
      totalFloors: d.totalFloors || 0,
      yearBuilt: d.yearBuilt,
      furnishing: d.furnishing,
      parking: d.parking || 0,
      petFriendly: d.petFriendly,
      amenities: d.amenities,
      pgDetails: d.pgDetails,
      address: { ...d.address, country: 'India' },
      location: { type: 'Point', coordinates: d.coordinates },
      nearby: d.nearby,
      owner: d.owner._id,
      agent: d.agent._id,
      createdBy: d.agent._id,
      images: d.type === 'pg' ? pgGallery(d.imageStart) : gallery(d.imageStart),
      featured: Boolean(d.featured),
      trending: Boolean(d.trending),
      views: d.views || 0,
      inquiriesCount: 0,
      availableFrom: daysAgo(20),
      approvedBy: admin._id,
      approvedAt: daysAgo(30),
      commissionRate: 2,
      history: [
        { action: 'created', note: 'Listing created', by: d.agent._id, at: daysAgo(32) },
        { action: 'approved', note: 'Approved by admin', by: admin._id, at: daysAgo(30) },
      ],
    });
    property.qrCode = await propertyQR(property);
    await property.save();
    properties.push(property);
  }
  const [p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, p12, p13, p14, p15] = properties;

  console.log('📄 Creating leases and agreements...');
  const now = new Date();
  const rental1Start = monthsAgo(5, 1);
  const rental1End = monthsAhead(7, 28);
  const rental1 = await Rental.create({
    rentalCode: 'RNT-2026-00001', property: p1._id, owner: owner1._id, tenant: renter1._id, agent: agent1._id,
    rentAmount: 85000, depositAmount: 170000, maintenanceCharge: 6500, startDate: rental1Start, endDate: rental1End, dueDay: 5,
    status: 'active',
    lateFeeConfig: { graceDays: 5, penaltyType: 'percent', amount: 2, maxLateFee: 5000 },
    deposit: { status: 'held', heldAmount: 170000, refundedAmount: 0 },
    paymentSchedule: buildRentSchedule({ startDate: rental1Start, endDate: rental1End, monthlyRent: 85000, dueDay: 5 }),
  });

  const rental2Start = monthsAgo(3, 1);
  const rental2End = monthsAhead(9, 28);
  const rental2 = await Rental.create({
    rentalCode: 'RNT-2026-00002', property: p3._id, owner: owner2._id, tenant: renter2._id, agent: agent1._id,
    rentAmount: 75000, depositAmount: 150000, maintenanceCharge: 5000, startDate: rental2Start, endDate: rental2End, dueDay: 5,
    status: 'active',
    lateFeeConfig: { graceDays: 5, penaltyType: 'fixed', amount: 1500, maxLateFee: 5000 },
    deposit: { status: 'held', heldAmount: 150000, refundedAmount: 0 },
    paymentSchedule: buildRentSchedule({ startDate: rental2Start, endDate: rental2End, monthlyRent: 75000, dueDay: 5 }),
  });

  // Historical (ended) tenancy for customer lease history.
  const rental3 = await Rental.create({
    rentalCode: 'RNT-2025-00003', property: p5._id, owner: owner1._id, tenant: renter1._id, agent: agent1._id,
    rentAmount: 30000, depositAmount: 60000, startDate: new Date('2024-04-01'), endDate: new Date('2025-03-31'), dueDay: 5,
    status: 'ended',
    deposit: { status: 'refunded', heldAmount: 60000, refundedAmount: 60000, refundedAt: new Date('2025-04-10') },
    paymentSchedule: buildRentSchedule({ startDate: new Date('2024-04-01'), endDate: new Date('2025-03-31'), monthlyRent: 30000, dueDay: 5 }).map((i) => ({
      ...i, status: 'paid', paidAt: i.dueDate, paidAmount: i.amount,
    })),
  });

  const agreement1 = await RentalAgreement.create({
    agreementNumber: 'AGR-2026-00001', rental: rental1._id, property: p1._id, owner: owner1._id, tenant: renter1._id,
    startDate: rental1Start, endDate: rental1End, monthlyRent: 85000, securityDeposit: 170000, dueDay: 5, noticePeriodDays: 30,
    terms: defaultTerms({ owner: owner1, tenant: renter1, property: p1, startDate: rental1Start, endDate: rental1End, monthlyRent: 85000, securityDeposit: 170000, dueDay: 5, noticePeriodDays: 30 }),
    clauses: defaultClauses(), status: 'active', activatedAt: monthsAgo(5, 2),
    signatures: {
      owner: { name: owner1.name, signedAt: monthsAgo(5, 2), ip: '127.0.0.1', accepted: true },
      tenant: { name: renter1.name, signedAt: monthsAgo(5, 3), ip: '127.0.0.1', accepted: true },
    },
    createdBy: owner1._id, sentAt: monthsAgo(5, 1),
  });
  rental1.agreement = agreement1._id;
  await rental1.save();

  const agreement2 = await RentalAgreement.create({
    agreementNumber: 'AGR-2026-00002', rental: rental2._id, property: p3._id, owner: owner2._id, tenant: renter2._id,
    startDate: rental2Start, endDate: rental2End, monthlyRent: 75000, securityDeposit: 150000, dueDay: 5, noticePeriodDays: 30,
    terms: defaultTerms({ owner: owner2, tenant: renter2, property: p3, startDate: rental2Start, endDate: rental2End, monthlyRent: 75000, securityDeposit: 150000, dueDay: 5, noticePeriodDays: 30 }),
    clauses: defaultClauses(), status: 'active', activatedAt: monthsAgo(3, 2),
    signatures: {
      owner: { name: owner2.name, signedAt: monthsAgo(3, 2), ip: '127.0.0.1', accepted: true },
      tenant: { name: renter2.name, signedAt: monthsAgo(3, 3), ip: '127.0.0.1', accepted: true },
    },
    createdBy: owner2._id, sentAt: monthsAgo(3, 1),
  });
  rental2.agreement = agreement2._id;
  await rental2.save();

  const agreement3 = await RentalAgreement.create({
    agreementNumber: 'AGR-2025-00003', rental: rental3._id, property: p5._id, owner: owner1._id, tenant: renter1._id,
    startDate: new Date('2024-04-01'), endDate: new Date('2025-03-31'), monthlyRent: 30000, securityDeposit: 60000, dueDay: 5,
    terms: defaultTerms({ owner: owner1, tenant: renter1, property: p5, startDate: new Date('2024-04-01'), endDate: new Date('2025-03-31'), monthlyRent: 30000, securityDeposit: 60000, dueDay: 5, noticePeriodDays: 30 }),
    clauses: defaultClauses(), status: 'expired',
    signatures: {
      owner: { name: owner1.name, signedAt: new Date('2024-03-28'), ip: '127.0.0.1', accepted: true },
      tenant: { name: renter1.name, signedAt: new Date('2024-03-29'), ip: '127.0.0.1', accepted: true },
    },
    createdBy: owner1._id,
  });
  rental3.agreement = agreement3._id;
  await rental3.save();

  console.log('💳 Creating payment history...');
  let paymentSeq = 1;
  // Historical records are labelled offline/manual payments: no gateway calls,
  // no simulated signatures, and no platform fee or commission ledger entries.
  const MANUAL_METHODS = ['cash', 'bank_transfer', 'upi', 'cheque'];
  async function createPaidPayment({ rental, property, agreement, user, type, amount, paidAt, scheduleItem, description }) {
    const method = MANUAL_METHODS[(paymentSeq - 1) % MANUAL_METHODS.length];
    const payment = await Payment.create({
      receiptNumber: receiptNumber(),
      user: user._id,
      payer: user._id,
      payerName: user.name,
      recipient: rental?.owner,
      recipientRole: rental ? 'owner' : undefined,
      rental: rental?._id,
      property: property._id,
      agreement: agreement?._id,
      type,
      amount,
      currency: 'INR',
      status: 'paid',
      method,
      gateway: 'manual',
      scheduleItemId: scheduleItem?._id,
      schedulePeriod: scheduleItem?.period,
      dueDate: scheduleItem?.dueDate,
      paidAt,
      verifiedAt: paidAt,
      description,
      platformFee: 0,
      metadata: { seeded: true, historical: true, gateway: 'manual', method, platformFee: 0, lateFee: scheduleItem?.lateFee || 0 },
    });
    paymentSeq += 1;
    await Transaction.create({
      transactionCode: transactionCode(), payment: payment._id, user: user._id, property: property._id, rental: rental?._id,
      type: type === 'security_deposit' ? 'deposit_credit' : 'rent_credit', direction: 'credit', amount,
      description: `${type.replace('_', ' ')} – ${payment.receiptNumber}`, status: 'completed', reference: payment.receiptNumber,
      metadata: { gateway: 'manual', method, platformFee: 0 },
    });
    return payment;
  }

  // Rental 1: two months paid, one overdue, current pending.
  let ownerRentPayment;
  for (let i = 0; i < 2; i += 1) {
    const item = rental1.paymentSchedule[i];
    const paidAt = new Date(item.dueDate);
    paidAt.setDate(paidAt.getDate() - 1);
    const payment = await createPaidPayment({ rental: rental1, property: p1, agreement: agreement1, user: renter1, type: 'rent', amount: item.amount, paidAt, scheduleItem: item, description: `Monthly rent – ${p1.title}` });
    if (i === 0) ownerRentPayment = payment;
    item.status = 'paid'; item.paidAt = paidAt; item.paidAmount = item.amount; item.payment = payment._id;
  }
  rental1.paymentSchedule[2].status = 'overdue';
  rental1.paymentSchedule[2].lateFee = 1700;
  await rental1.save();

  const deposit1 = await createPaidPayment({ rental: rental1, property: p1, agreement: agreement1, user: renter1, type: 'security_deposit', amount: 170000, paidAt: monthsAgo(5, 2), description: `Security deposit – ${p1.title}` });

  // Rental 2: two months paid, current pending.
  for (let i = 0; i < 2; i += 1) {
    const item = rental2.paymentSchedule[i];
    const paidAt = new Date(item.dueDate);
    paidAt.setDate(paidAt.getDate() - 2);
    const payment = await createPaidPayment({ rental: rental2, property: p3, agreement: agreement2, user: renter2, type: 'rent', amount: item.amount, paidAt, scheduleItem: item, description: `Monthly rent – ${p3.title}` });
    item.status = 'paid'; item.paidAt = paidAt; item.paidAmount = item.amount; item.payment = payment._id;
  }
  await rental2.save();
  await createPaidPayment({ rental: rental2, property: p3, agreement: agreement2, user: renter2, type: 'security_deposit', amount: 150000, paidAt: monthsAgo(3, 2), description: `Security deposit – ${p3.title}` });

  // Historical rental payments (last two months of that lease).
  for (const item of rental3.paymentSchedule.slice(-2)) {
    await createPaidPayment({ rental: rental3, property: p5, agreement: agreement3, user: renter1, type: 'rent', amount: item.amount, paidAt: new Date(item.dueDate), scheduleItem: item, description: `Monthly rent – ${p5.title}` });
  }

  console.log('🔧 Creating maintenance requests...');
  const maintenance = await MaintenanceRequest.create([
    {
      ticketId: ticketId(), property: p1._id, rental: rental1._id, tenant: renter1._id, owner: owner1._id, assignedTo: staff1._id,
      title: 'Kitchen sink leaking under the cabinet', description: 'Water is pooling inside the cabinet below the sink since yesterday evening. I have placed a bucket but it fills up within an hour. Please send someone urgently.',
      category: 'plumbing', priority: 'high', status: 'in_progress', assignedAt: daysAgo(2), startedAt: daysAgo(1), deadline: daysAhead(1),
      images: [{ url: img(5) }],
      history: [
        { status: 'pending', note: 'Request submitted', by: renter1._id, at: daysAgo(3) },
        { status: 'assigned', note: 'Assigned to Imran Shaikh', by: owner1._id, at: daysAgo(2) },
        { status: 'in_progress', note: 'Replacement valve procured, work started', by: staff1._id, at: daysAgo(1) },
      ],
    },
    {
      ticketId: ticketId(), property: p1._id, rental: rental1._id, tenant: renter1._id, owner: owner1._id,
      title: 'Air conditioner not cooling in master bedroom', description: 'The AC turns on but does not cool. It was serviced six months ago. Would appreciate a check before the weekend.',
      category: 'hvac', priority: 'medium', status: 'pending', deadline: daysAhead(4),
      images: [], history: [{ status: 'pending', note: 'Request submitted', by: renter1._id, at: daysAgo(1) }],
    },
    {
      ticketId: ticketId(), property: p3._id, rental: rental2._id, tenant: renter2._id, owner: owner2._id, assignedTo: staff2._id,
      title: 'Electrical socket sparking in home office', description: 'The socket near the study desk sparked when I plugged in a monitor. I have switched off the circuit. This feels unsafe.',
      category: 'electrical', priority: 'urgent', status: 'assigned', assignedAt: daysAgo(0), deadline: daysAhead(1),
      images: [{ url: img(7) }],
      history: [
        { status: 'pending', note: 'Request submitted', by: renter2._id, at: daysAgo(1) },
        { status: 'assigned', note: 'Assigned to Vikram Singh', by: owner2._id, at: daysAgo(0) },
      ],
    },
    {
      ticketId: ticketId(), property: p3._id, rental: rental2._id, tenant: renter2._id, owner: owner2._id, assignedTo: staff1._id,
      title: 'Deep cleaning before move-in', description: 'Requesting a full deep clean of kitchen, bathrooms and balconies before we fully move in.',
      category: 'cleaning', priority: 'low', status: 'completed', assignedAt: monthsAgo(3, 10), startedAt: monthsAgo(3, 11), completedAt: monthsAgo(3, 12),
      resolutionNotes: 'Full deep clean completed including chimney degreasing and bathroom descaling.',
      completionImages: [{ url: img(9) }], cost: 4500, ownerApproval: 'approved', ownerApprovedAt: monthsAgo(3, 13),
      rating: 5, feedback: 'Excellent work, the kitchen looks brand new.',
      history: [
        { status: 'pending', note: 'Request submitted', by: renter2._id, at: monthsAgo(3, 9) },
        { status: 'assigned', note: 'Assigned to Imran Shaikh', by: owner2._id, at: monthsAgo(3, 10) },
        { status: 'completed', note: 'Deep clean finished', by: staff1._id, at: monthsAgo(3, 12) },
        { status: 'completed', note: 'Owner approved', by: owner2._id, at: monthsAgo(3, 13) },
      ],
    },
    {
      ticketId: ticketId(), property: p1._id, rental: rental1._id, tenant: renter1._id, owner: owner1._id, assignedTo: staff1._id,
      title: 'Bathroom tap replacement', description: 'The guest bathroom tap is loose and drips continuously. Requesting replacement.',
      category: 'plumbing', priority: 'medium', status: 'completed', assignedAt: daysAgo(8), startedAt: daysAgo(7), completedAt: daysAgo(6),
      resolutionNotes: 'Replaced the mixer tap and checked both inlet valves.',
      completionImages: [{ url: img(11) }], cost: 1800, ownerApproval: 'pending',
      history: [
        { status: 'pending', note: 'Request submitted', by: renter1._id, at: daysAgo(9) },
        { status: 'assigned', note: 'Assigned to Imran Shaikh', by: owner1._id, at: daysAgo(8) },
        { status: 'completed', note: 'Tap replaced', by: staff1._id, at: daysAgo(6) },
      ],
    },
  ]);

  console.log('💼 Creating purchase deals, payouts and settlement ledger...');
  // Sale deals are independent of rent. Brokerage below is a separately agreed
  // payment to the agent; PropertyHub never deducts a platform fee or commission.
  const purchase = await Purchase.create({
    purchaseCode: purchaseCode(),
    buyer: customer2._id, owner: owner2._id, agent: agent1._id, property: p6._id,
    totalAmount: p6.price, bookingAmount: 1000000, bookingPaidAmount: 1000000,
    brokerageRate: 1.5, brokerageAmount: Math.round(p6.price * 0.015),
    status: 'installments',
    installments: [
      { label: 'First installment', amount: 5000000, dueDate: monthsAgo(1, 10), status: 'paid', paidAmount: 5000000, paidAt: daysAgo(9) },
      { label: 'Final installment', amount: p6.price - 1000000 - 5000000, dueDate: monthsAhead(3, 10), status: 'pending' },
    ],
    notes: 'Demo purchase deal. Brokerage is a separately agreed agent payout; no platform fee, subscription, listing fee or commission applies.',
    createdBy: agent1._id,
  });

  const bookingPayment = await Payment.create({
    receiptNumber: receiptNumber(),
    user: customer2._id, payer: customer2._id, payerName: customer2.name,
    recipient: owner2._id, recipientName: owner2.name, recipientRole: 'owner',
    purchase: purchase._id, property: p6._id,
    type: 'booking', amount: purchase.bookingAmount, currency: 'INR', status: 'paid',
    method: 'bank_transfer', gateway: 'manual', platformFee: 0,
    paidAt: daysAgo(12), verifiedAt: daysAgo(12),
    description: `Booking amount – ${p6.title}`,
    createdBy: agent1._id,
    metadata: { seeded: true, historical: true, gateway: 'manual', method: 'bank_transfer', purchaseCode: purchase.purchaseCode, platformFee: 0 },
  });
  const installmentPayment = await Payment.create({
    receiptNumber: receiptNumber(),
    user: customer2._id, payer: customer2._id, payerName: customer2.name,
    recipient: owner2._id, recipientName: owner2.name, recipientRole: 'owner',
    purchase: purchase._id, property: p6._id,
    installmentId: String(purchase.installments[0]._id),
    type: 'purchase_installment', amount: purchase.installments[0].amount, currency: 'INR', status: 'paid',
    method: 'upi', gateway: 'manual', platformFee: 0,
    paidAt: daysAgo(9), verifiedAt: daysAgo(9),
    description: `First purchase installment – ${p6.title}`,
    createdBy: agent1._id,
    metadata: { seeded: true, historical: true, gateway: 'manual', method: 'upi', purchaseCode: purchase.purchaseCode, platformFee: 0 },
  });
  purchase.installments[0].payment = installmentPayment._id;
  await purchase.save();
  await Transaction.create([
    {
      transactionCode: transactionCode(), payment: bookingPayment._id, user: owner2._id,
      payer: customer2._id, recipient: owner2._id, recipientRole: 'owner', property: p6._id,
      type: 'booking_credit', direction: 'credit', amount: bookingPayment.amount,
      description: `Booking payment recorded – ${bookingPayment.receiptNumber}`, status: 'completed',
      metadata: { gateway: 'manual', method: 'bank_transfer', platformFee: 0 },
    },
    {
      transactionCode: transactionCode(), payment: installmentPayment._id, user: owner2._id,
      payer: customer2._id, recipient: owner2._id, recipientRole: 'owner', property: p6._id,
      type: 'adjustment', direction: 'credit', amount: installmentPayment.amount,
      description: `Purchase installment recorded – ${installmentPayment.receiptNumber}`, status: 'completed',
      metadata: { gateway: 'manual', method: 'upi', platformFee: 0 },
    },
  ]);

  const payouts = await Payout.create([
    {
      payoutCode: payoutCode(), recipient: owner1._id, recipientRole: 'owner',
      amount: ownerRentPayment.amount, currency: 'INR', status: 'approved',
      sourceType: 'rent', sourceId: rental1._id, payment: ownerRentPayment._id,
      description: `Historical rent remittance – ${p1.title} (no fee or deduction)`,
      requestedBy: owner1._id, approvedBy: admin._id, approvedAt: daysAgo(4),
      metadata: { seeded: true, historical: true, platformFee: 0, deduction: 0, settlement: 'manual', note: 'Offline record; no gateway payout was created.' },
    },
    {
      payoutCode: payoutCode(), recipient: staff1._id, recipientRole: 'staff',
      amount: 4500, currency: 'INR', status: 'approved',
      sourceType: 'maintenance', sourceId: maintenance[3]._id, maintenanceRequest: maintenance[3]._id,
      description: 'Maintenance payout – deep cleaning work order (no fee or deduction)',
      requestedBy: staff1._id, approvedBy: owner2._id, approvedAt: monthsAgo(3, 14),
      metadata: { seeded: true, historical: true, platformFee: 0, deduction: 0, settlement: 'manual', note: 'Offline record; no gateway payout was created.' },
    },
    {
      payoutCode: payoutCode(), recipient: agent1._id, recipientRole: 'agent',
      amount: purchase.brokerageAmount, currency: 'INR', status: 'pending',
      sourceType: 'brokerage', sourceId: purchase._id, purchase: purchase._id,
      description: `Separately agreed brokerage for ${purchase.purchaseCode} (not a platform commission)`,
      requestedBy: agent1._id,
      metadata: { seeded: true, brokerageRate: purchase.brokerageRate, platformFee: 0, deduction: 0 },
    },
  ]);
  purchase.brokeragePayoutCreated = true;
  await purchase.save();

  console.log('📨 Creating leads, visits and applications...');
  const inquiries = await Inquiry.create([
    {
      property: p2._id, user: customer1._id, name: customer1.name, email: customer1.email, phone: customer1.phone,
      message: 'I would like to schedule a visit this weekend. Is the apartment available from the 1st of next month? Also, is the furniture included in the rent?',
      type: 'visit', subject: `Inquiry about ${p2.title}`, status: 'new', owner: owner1._id, assignedTo: agent2._id, source: 'authenticated',
    },
    {
      property: p4._id, user: customer2._id, name: customer2.name, email: customer2.email, phone: customer2.phone,
      message: 'We are a family of three relocating to Pune. Is the Kharadi flat pet-friendly, and would the owner consider a two-year lease?',
      type: 'info', subject: `Inquiry about ${p4.title}`, status: 'contacted', owner: owner2._id, assignedTo: agent2._id,
      responses: [{ by: agent2._id, message: 'Hi Dev, thanks for reaching out. The flat is not pet-friendly, but we have a similar pet-friendly villa in Baner. I can arrange a call tomorrow.', at: daysAgo(1) }],
      isRead: true,
    },
    {
      property: p6._id, user: customer2._id, name: customer2.name, email: customer2.email, phone: customer2.phone,
      message: 'Interested in this villa for an end-use purchase. Can you share the floor plan and society maintenance details? We are pre-approved for financing.',
      type: 'offer', subject: `Offer inquiry – ${p6.title}`, status: 'qualified', owner: owner2._id, assignedTo: agent1._id, budget: { min: 35000000, max: 39000000 },
    },
    {
      property: p8._id, user: customer1._id, name: customer1.name, email: customer1.email, phone: customer1.phone,
      message: 'Is the deposit negotiable? My company is relocating me to Hyderabad next month and I would prefer a 12-month lease.',
      type: 'callback', subject: `Inquiry about ${p8.title}`, status: 'converted', owner: owner2._id, assignedTo: agent1._id,
      responses: [{ by: agent1._id, message: 'We can discuss the deposit on a call. The owner is open to a 12-month lease.', at: daysAgo(4) }],
    },
    {
      property: null, user: null, name: 'Karan Iyer', email: 'karan.iyer@example.com', phone: '+91 98999 00112',
      message: 'I am a property owner in Chennai looking to list two apartments. Could your team help with onboarding and photography?',
      type: 'contact', subject: 'Listing my property', status: 'new', source: 'website',
    },
  ]);
  await Property.findByIdAndUpdate(p2._id, { $inc: { inquiriesCount: 2 } });
  await Property.findByIdAndUpdate(p4._id, { $inc: { inquiriesCount: 1 } });
  await Property.findByIdAndUpdate(p6._id, { $inc: { inquiriesCount: 3 } });
  await Property.findByIdAndUpdate(p8._id, { $inc: { inquiriesCount: 1 } });

  await Appointment.create([
    {
      property: p2._id, user: customer1._id, agent: agent2._id, owner: owner1._id, scheduledAt: daysAhead(2), durationMinutes: 30,
      mode: 'in_person', status: 'pending', notes: 'Would like to see the lake view and parking.',
    },
    {
      property: p6._id, user: customer2._id, agent: agent1._id, owner: owner2._id, scheduledAt: daysAhead(4), durationMinutes: 45,
      mode: 'in_person', status: 'confirmed', notes: 'Bringing my spouse and architect.',
    },
    {
      property: p5._id, user: customer1._id, agent: agent1._id, owner: owner1._id, scheduledAt: daysAgo(6), durationMinutes: 30,
      mode: 'video', status: 'completed', notes: 'Virtual walkthrough completed.', feedback: 'Very helpful tour.',
    },
    {
      property: p4._id, user: customer2._id, agent: agent2._id, owner: owner2._id, scheduledAt: daysAhead(1), durationMinutes: 30,
      mode: 'in_person', status: 'confirmed', notes: 'Discussing lease terms.',
    },
  ]);

  const app1 = await RentalApplication.create({
    applicationNumber: applicationNumber(), property: p2._id, applicant: customer1._id, owner: owner1._id, agent: agent2._id,
    message: 'I am a product manager relocating to Mumbai. I have a stable income and can provide employer verification. Looking to move in next month.',
    moveInDate: daysAhead(21), leaseTermMonths: 11, occupants: 1,
    employment: { employer: 'Northstar Labs', jobTitle: 'Senior Product Manager', monthlyIncome: 210000 },
    status: 'submitted',
  });
  await RentalApplication.create({
    applicationNumber: applicationNumber(), property: p4._id, applicant: customer2._id, owner: owner2._id, agent: agent2._id,
    message: 'Family of three, both working professionals. Interested in a long-term lease with the option to renew.',
    moveInDate: daysAhead(30), leaseTermMonths: 24, occupants: 3,
    employment: { employer: 'Nimbus Systems', jobTitle: 'Engineering Manager', monthlyIncome: 240000 },
    status: 'under_review', reviewedBy: agent2._id, reviewedAt: daysAgo(1), reviewNote: 'Documents received, verifying employment.',
  });

  console.log('💬 Creating conversations, favourites and reviews...');
  const convo1 = await Conversation.create({
    participants: [{ user: customer1._id, unread: 1, lastReadAt: daysAgo(1) }, { user: agent2._id, unread: 0 }],
    property: p2._id, subject: `Question about ${p2.title}`, lastMessage: 'Great, I have tentatively blocked Saturday 11 AM for the visit.',
    lastMessageAt: daysAgo(1), lastSender: agent2._id,
  });
  await Message.create([
    { conversation: convo1._id, sender: customer1._id, text: 'Hi Riya, is the Powai apartment still available? I loved the photos.', readBy: [customer1._id, agent2._id], createdAt: daysAgo(2) },
    { conversation: convo1._id, sender: agent2._id, text: 'Hi Sara! Yes, it is available and fully furnished. Would you like to visit this weekend?', readBy: [customer1._id, agent2._id], createdAt: daysAgo(2) },
    { conversation: convo1._id, sender: customer1._id, text: 'Saturday morning would work well. Is 11 AM okay?', readBy: [customer1._id, agent2._id], createdAt: daysAgo(1) },
    { conversation: convo1._id, sender: agent2._id, text: 'Great, I have tentatively blocked Saturday 11 AM for the visit.', readBy: [agent2._id], createdAt: daysAgo(1) },
  ]);

  const convo2 = await Conversation.create({
    participants: [{ user: renter1._id, unread: 1 }, { user: owner1._id, unread: 0 }],
    property: p1._id, subject: 'Kitchen leak follow-up', lastMessage: 'The plumber will be there tomorrow between 10 and 11 AM.',
    lastMessageAt: daysAgo(1), lastSender: owner1._id,
  });
  await Message.create([
    { conversation: convo2._id, sender: renter1._id, text: 'Hi Rohan, the kitchen leak is getting worse. Could you please expedite?', readBy: [renter1._id, owner1._id], createdAt: daysAgo(2) },
    { conversation: convo2._id, sender: owner1._id, text: 'The plumber will be there tomorrow between 10 and 11 AM. Sorry for the trouble, Neha.', readBy: [owner1._id], createdAt: daysAgo(1) },
  ]);

  const convo3 = await Conversation.create({
    participants: [{ user: customer2._id, unread: 0 }, { user: agent1._id, unread: 0 }],
    property: p6._id, subject: 'Koramangala villa documents', lastMessage: 'I have emailed the floor plan and society details.',
    lastMessageAt: daysAgo(3), lastSender: agent1._id,
  });
  await Message.create([
    { conversation: convo3._id, sender: customer2._id, text: 'Could you share the floor plan and maintenance details for the Koramangala villa?', readBy: [customer2._id, agent1._id], createdAt: daysAgo(3) },
    { conversation: convo3._id, sender: agent1._id, text: 'I have emailed the floor plan and society details.', readBy: [customer2._id, agent1._id], createdAt: daysAgo(3) },
  ]);

  await Favorite.create([
    { user: customer1._id, property: p2._id },
    { user: customer1._id, property: p5._id },
    { user: customer1._id, property: p6._id },
    { user: customer2._id, property: p4._id },
    { user: customer2._id, property: p6._id },
    { user: renter2._id, property: p14._id },
  ]);

  const reviews = await Review.create([
    {
      property: p1._id, user: renter1._id, rental: rental1._id, rating: 5, title: 'A genuinely premium home',
      comment: 'The apartment is exactly as pictured, and the building staff are excellent. Rohan is a responsive landlord and maintenance issues are handled quickly.',
      status: 'approved', isVerifiedTenant: true, moderatedBy: admin._id,
    },
    {
      property: p3._id, user: renter2._id, rental: rental2._id, rating: 4, title: 'Spacious villa, great community',
      comment: 'The villa is spacious and the gated community is quiet. Commute to Hinjewadi can take a while at peak hours, but the home itself is excellent.',
      status: 'approved', isVerifiedTenant: true, moderatedBy: admin._id,
    },
    {
      property: p2._id, user: customer1._id, rating: 4, title: 'Lovely lake view',
      comment: 'Saw this during a visit. Natural light is fantastic and the furnishing is tasteful. Parking is a bit tight for a large car.',
      status: 'approved', isVerifiedTenant: false, moderatedBy: admin._id,
    },
    {
      property: p6._id, user: customer2._id, rating: 5, title: 'Exceptional build quality',
      comment: 'The finishes are genuinely luxury grade and the terrace garden is stunning. Pricing feels fair for Koramangala.',
      status: 'approved', isVerifiedTenant: false, moderatedBy: admin._id,
    },
    {
      property: p14._id, user: customer1._id, rating: 3, title: 'Great location, compact unit',
      comment: 'Indiranagar is unbeatable for walkability, though the flat is compact for two people working from home.',
      status: 'pending',
    },
  ]);
  for (const propertyId of [p1._id, p3._id, p2._id, p6._id, p14._id]) {
    const approved = reviews.filter((r) => String(r.property) === String(propertyId) && r.status === 'approved');
    if (approved.length) {
      const avg = approved.reduce((s, r) => s + r.rating, 0) / approved.length;
      await Property.findByIdAndUpdate(propertyId, { rating: Math.round(avg * 10) / 10, reviewCount: approved.length });
    }
  }

  // Star ratings across the expanded catalog so buyers can compare real scores.
  const reviewUsers = [customer1, customer2, renter1, renter2];
  const reviewedProperties = new Set(reviews.map((r) => String(r.property)));
  const freshTargets = (list, count) => list.filter((p) => !reviewedProperties.has(String(p._id))).slice(0, count);
  const ratedTargets = [
    ...freshTargets(properties.filter((p) => p.address?.state === 'Gujarat'), 12),
    ...freshTargets(properties.filter((p) => p.address?.state !== 'Gujarat' && ['villa', 'bungalow', 'office', 'commercial'].includes(p.type)), 6),
  ];
  const catalogReviews = [];
  ratedTargets.forEach((property, i) => {
    const rating = 4 + (i % 2);
    catalogReviews.push({
      property: property._id,
      user: reviewUsers[i % reviewUsers.length]._id,
      rating,
      title: rating === 5 ? 'Excellent viewing experience' : 'Solid choice',
      comment: `Visited ${property.title}. The listing details matched the site, the neighbourhood was easy to reach and the team answered all my questions. Good value for ${property.address.city}.`,
      status: 'approved',
      isVerifiedTenant: false,
      moderatedBy: admin._id,
    });
  });
  if (catalogReviews.length) await Review.insertMany(catalogReviews);
  for (const property of ratedTargets) {
    await Property.findByIdAndUpdate(property._id, { rating: 4 + (ratedTargets.indexOf(property) % 2), reviewCount: 1 });
  }

  console.log('📁 Creating documents and notifications...');
  await Document.create([
    { owner: renter1._id, name: 'Aadhaar Card (masked)', type: 'id_proof', url: `${env.serverUrl}/uploads/demo/aadhaar-sample.pdf`, mimeType: 'application/pdf', size: 248000, verified: true, verifiedBy: admin._id, verifiedAt: daysAgo(150), relatedModel: 'User', relatedId: renter1._id },
    { owner: renter1._id, name: 'Employment verification letter', type: 'income_proof', url: `${env.serverUrl}/uploads/demo/employment-letter.pdf`, mimeType: 'application/pdf', size: 184000, verified: true, verifiedBy: admin._id, verifiedAt: daysAgo(150), relatedModel: 'User', relatedId: renter1._id },
    { owner: renter1._id, name: 'Rental agreement – Skyline Bandra', type: 'agreement', url: `${env.serverUrl}/api/agreements/${agreement1._id}/pdf`, mimeType: 'application/pdf', relatedModel: 'RentalAgreement', relatedId: agreement1._id },
    { owner: renter2._id, name: 'PAN Card', type: 'id_proof', url: `${env.serverUrl}/uploads/demo/pan-sample.pdf`, mimeType: 'application/pdf', size: 96000, relatedModel: 'User', relatedId: renter2._id },
    { owner: owner1._id, name: 'Property tax receipt – Bandra', type: 'property_doc', url: `${env.serverUrl}/uploads/demo/property-tax.pdf`, mimeType: 'application/pdf', size: 320000, verified: true, verifiedBy: admin._id, verifiedAt: daysAgo(60), relatedModel: 'Property', relatedId: p1._id },
  ]);

  await writeDemoPdf('aadhaar-sample.pdf', 'Identity Proof (Sample)', [
    'Name: Neha Verma',
    'Document: Aadhaar Card (masked)',
    'Verification status: Verified by PropertyHub compliance team.',
    'Reference: PH-KYC-2026-00184',
  ]);
  await writeDemoPdf('employment-letter.pdf', 'Employment Verification (Sample)', [
    'Employee: Neha Verma',
    'Employer: Lumen Design Studio',
    'Designation: Senior Product Designer',
    'Annual compensation: INR 22,20,000',
    'This letter confirms ongoing full-time employment.',
  ]);
  await writeDemoPdf('pan-sample.pdf', 'Tax Identity (Sample)', [
    'Name: Arjun Patel',
    'Document: PAN Card (masked)',
    'Status: Pending PropertyHub verification.',
  ]);
  await writeDemoPdf('property-tax.pdf', 'Property Tax Receipt (Sample)', [
    'Property: Skyline 3 BHK Apartment, Bandra West, Mumbai',
    'Assessment year: 2026-27',
    'Municipal corporation: Brihanmumbai Municipal Corporation',
    'Receipt status: Paid',
  ]);

  await Notification.create([
    { user: renter1._id, type: 'rent_due', title: 'Rent payment overdue', message: 'Your rent for Skyline 3 BHK Apartment in Bandra West is overdue. A late fee may apply.', link: '/dashboard/payments', priority: 'high', createdAt: daysAgo(3) },
    { user: renter1._id, type: 'maintenance', title: 'Work in progress', message: 'Imran Shaikh has started work on your kitchen sink request.', link: '/dashboard/maintenance', createdAt: daysAgo(1) },
    { user: renter1._id, type: 'message', title: 'New message from Rohan Mehta', message: 'The plumber will be there tomorrow between 10 and 11 AM.', link: '/dashboard/messages', createdAt: daysAgo(1) },
    { user: renter1._id, type: 'payment', title: 'Payment successful', message: 'Your rent payment was received. Your receipt is available to download.', link: '/dashboard/payments', read: true, createdAt: monthsAgo(2, 4) },
    { user: owner1._id, type: 'inquiry', title: 'New property inquiry', message: 'Sara Khan is interested in Sunlit 2 BHK in Powai with Lake View.', link: '/dashboard/inquiries', createdAt: daysAgo(1) },
    { user: owner1._id, type: 'payment', title: 'Rent received', message: 'Neha Verma paid rent for Skyline 3 BHK Apartment in Bandra West.', link: '/dashboard/payments', read: true, createdAt: monthsAgo(2, 4) },
    { user: owner1._id, type: 'maintenance', title: 'Work completed – approval needed', message: 'Bathroom tap replacement was completed by Imran Shaikh. Review and approve.', link: '/dashboard/maintenance', createdAt: daysAgo(6) },
    { user: agent1._id, type: 'inquiry', title: 'Lead assigned to you', message: 'Dev Malhotra – offer inquiry for Luxury 4 BHK Villa in Koramangala.', link: '/dashboard/inquiries', createdAt: daysAgo(2) },
    { user: agent1._id, type: 'appointment', title: 'New visit request', message: 'Dev Malhotra wants to visit Luxury 4 BHK Villa in Koramangala.', link: '/dashboard/appointments', createdAt: daysAgo(2) },
    { user: agent2._id, type: 'inquiry', title: 'New lead assigned', message: 'Sara Khan is interested in Sunlit 2 BHK in Powai with Lake View.', link: '/dashboard/inquiries', createdAt: daysAgo(1) },
    { user: customer1._id, type: 'appointment', title: 'Visit request sent', message: 'Your visit for Sunlit 2 BHK in Powai with Lake View is pending confirmation.', link: '/dashboard/appointments', createdAt: daysAgo(1) },
    { user: customer1._id, type: 'application', title: 'Application submitted', message: 'Your rental application for Sunlit 2 BHK is under review.', link: '/dashboard/applications', createdAt: daysAgo(1) },
    { user: customer2._id, type: 'appointment', title: 'Visit confirmed', message: 'Your visit to Luxury 4 BHK Villa in Koramangala is confirmed.', link: '/dashboard/appointments', read: true, createdAt: daysAgo(2) },
    { user: admin._id, type: 'approval', title: 'Professional account pending', message: 'One owner and one agent account are awaiting verification.', link: '/dashboard/users?approval=pending', createdAt: daysAgo(1) },
    { user: admin._id, type: 'approval', title: 'Listing awaiting moderation', message: 'A new listing needs review before it can go live.', link: '/dashboard/approvals', createdAt: daysAgo(2) },
    { user: staff1._id, type: 'maintenance', title: 'New work order assigned', message: 'Bathroom tap replacement – high priority.', link: '/dashboard/maintenance', createdAt: daysAgo(8) },
    { user: staff1._id, type: 'maintenance', title: 'New work order assigned', message: 'Kitchen sink leaking under the cabinet.', link: '/dashboard/maintenance', createdAt: daysAgo(2) },
    { user: staff2._id, type: 'maintenance', title: 'Urgent work order', message: 'Electrical socket sparking in home office.', link: '/dashboard/maintenance', priority: 'high', createdAt: daysAgo(0) },
    { user: owner2._id, type: 'application', title: 'New rental application', message: 'Dev Malhotra applied for Elegant 3 BHK in Kharadi.', link: '/dashboard/applications', createdAt: daysAgo(2) },
    { user: owner2._id, type: 'payment', title: 'Rent received', message: 'Arjun Patel paid rent for Modern 4 BHK Villa in Baner.', link: '/dashboard/payments', read: true, createdAt: monthsAgo(1, 4) },
  ]);

  console.log('⚙️  Creating settings and audit trail...');
  await SystemSetting.create([
    { key: 'site.name', value: 'PropertyHub', description: 'Public site name', group: 'general', updatedBy: admin._id },
    { key: 'site.tagline', value: 'Smart Real Estate & Rental Ecosystem', description: 'Marketing tagline', group: 'general', updatedBy: admin._id },
    { key: 'site.description', value: 'A smarter way to buy, rent and manage property — verified listings, digital agreements, secure rent payments and real-time maintenance.', description: 'Public description shown across the website', group: 'general', updatedBy: admin._id },
    { key: 'site.copyright', value: 'PropertyHub Technologies Pvt. Ltd. All rights reserved.', description: 'Footer copyright text', group: 'general', updatedBy: admin._id },
    { key: 'contact.email', value: 'hello@propertyhub.dev', description: 'Support email', group: 'contact', updatedBy: admin._id },
    { key: 'contact.phone', value: '+91 22 4000 1200', description: 'Support phone', group: 'contact', updatedBy: admin._id },
    { key: 'contact.address', value: 'Level 6, One BKC, Bandra Kurla Complex, Mumbai 400051', description: 'Registered office', group: 'contact', updatedBy: admin._id },
    { key: 'contact.hours', value: 'Mon–Sat, 9:00–19:00 IST', description: 'Support hours', group: 'contact', updatedBy: admin._id },
    { key: 'rent.graceDays', value: 5, description: 'Default rent grace period', group: 'rentals', updatedBy: admin._id },
    { key: 'property.autoApprove', value: false, description: 'Auto approve new listings', group: 'properties', updatedBy: admin._id },
    { key: 'googleImporter.enabled', value: false, description: 'Google Places importer stays paused until Super Admin enables it', group: 'integrations', updatedBy: admin._id },
    { key: 'maintenance.maxOpenPerTenant', value: 5, description: 'Maximum concurrent requests', group: 'maintenance', updatedBy: admin._id },
    { key: 'siteMaintenance.enabled', value: false, description: 'Turn scheduled site maintenance on or off', group: 'system', updatedBy: admin._id },
    { key: 'siteMaintenance.date', value: '', description: 'Maintenance date (YYYY-MM-DD, IST)', group: 'system', updatedBy: admin._id },
    { key: 'siteMaintenance.startTime', value: '14:00', description: 'Maintenance start time (IST, 24-hour)', group: 'system', updatedBy: admin._id },
    { key: 'siteMaintenance.endTime', value: '14:30', description: 'Maintenance end time (IST, 24-hour). Maintenance removes itself after this time.', group: 'system', updatedBy: admin._id },
    { key: 'siteMaintenance.message', value: 'We are performing scheduled maintenance. Service will resume shortly.', description: 'Message shown to visitors during maintenance', group: 'system', updatedBy: admin._id },
    { key: 'siteMaintenance.autoClosedAt', value: '', description: 'Timestamp when the last window auto-closed', group: 'system', updatedBy: admin._id },
  ]);

  await AuditLog.create([
    { actor: admin._id, actorRole: 'superadmin', action: 'seed.database', entity: 'System', description: 'Demo database seeded', ip: '127.0.0.1', status: 'success' },
    { actor: admin._id, actorRole: 'superadmin', action: 'admin.user_approved', entity: 'User', entityId: owner1._id, description: `${owner1.email} approved`, ip: '127.0.0.1' },
    { actor: admin._id, actorRole: 'superadmin', action: 'admin.user_approved', entity: 'User', entityId: agent1._id, description: `${agent1.email} approved`, ip: '127.0.0.1' },
    { actor: owner1._id, actorRole: 'owner', action: 'property.created', entity: 'Property', entityId: p1._id, description: p1.title, ip: '127.0.0.1' },
    { actor: agent1._id, actorRole: 'agent', action: 'agreement.signed', entity: 'RentalAgreement', entityId: agreement1._id, description: 'Owner signature recorded', ip: '127.0.0.1' },
    { actor: renter1._id, actorRole: 'customer', action: 'payment.settled', entity: 'Payment', entityId: deposit1._id, description: 'Security deposit paid (manual, no fees)', ip: '127.0.0.1' },
  ]);

  // Fix demo doc for application references.
  void app1;

  const summary = {
    users: users.length,
    properties: properties.length,
    rentals: 3,
    agreements: 3,
    payments: await Payment.countDocuments(),
    purchases: await Purchase.countDocuments(),
    payouts: await Payout.countDocuments(),
    maintenance: maintenance.length,
    inquiries: inquiries.length,
    appointments: await Appointment.countDocuments(),
    conversations: 3,
    reviews: await Review.countDocuments(),
  };

  console.log('\n✅ PropertyHub seed complete');
  console.table(summary);
  console.log('\n🔐 Demo accounts (development only)');
  console.table([
    { role: 'Super Admin', email: 'admin@propertyhub.dev', password: PASSWORD },
    { role: 'Property Owner', email: 'owner@propertyhub.dev', password: PASSWORD },
    { role: 'Second Owner', email: 'priya@propertyhub.dev', password: PASSWORD },
    { role: 'Real Estate Agent', email: 'agent@propertyhub.dev', password: PASSWORD },
    { role: 'Second Agent', email: 'riya@propertyhub.dev', password: PASSWORD },
    { role: 'Customer / Renter', email: 'customer3@propertyhub.dev', password: PASSWORD },
    { role: 'Customer / Renter', email: 'customer4@propertyhub.dev', password: PASSWORD },
    { role: 'Customer / Buyer', email: 'customer@propertyhub.dev', password: PASSWORD },
    { role: 'Second Customer', email: 'customer2@propertyhub.dev', password: PASSWORD },
    { role: 'Maintenance Staff', email: 'staff@propertyhub.dev', password: PASSWORD },
    { role: 'Second Staff', email: 'staff2@propertyhub.dev', password: PASSWORD },
  ]);
  console.log('\nStart the app with: npm run dev (from the project root)\n');
  await mongoose.connection.close();
}

seed().catch(async (err) => {
  console.error('❌ Seed failed:', err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
