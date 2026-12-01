'use strict';

/* Google Places (New) search adapter for importing real place data into listings.
 * Google does not provide rent, bedrooms or verified availability, so imported
 * records are explicitly labelled and marked "price on request". */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const env = require('../config/env');
const logger = require('../utils/logger');
const SystemSetting = require('../models/SystemSetting');
const { INDIA, ALL_CITIES } = require('../constants/india');

const SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const SERVER_ENV_PATH = path.resolve(__dirname, '../../.env');
const SERVER_KEY_NAME = 'GOOGLE_MAPS_API_KEY';
const TOGGLE_KEY = 'googleImporter.enabled';
let configuredMapsApiKey = env.mapsApiKey;
const FIELD_MASK = [
  'places.id',
  'places.name',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.photos',
  'places.businessStatus',
  'places.googleMapsUri',
  'places.types',
].join(',');

const STATE_NAMES = INDIA.map((entry) => entry.state);

function envLinePatterns(name) {
  return {
    active: new RegExp(`^[ \\t]*${name}[ \\t]*=([^\\r\\n]*)$`, 'm'),
    commented: new RegExp(`^[ \\t]*#[ \\t]*${name}[ \\t]*=([^\\r\\n]*)$`, 'm'),
    activeAll: new RegExp(`^[ \\t]*${name}[ \\t]*=[^\\r\\n]*$`, 'gm'),
    commentedAll: new RegExp(`^[ \\t]*#[ \\t]*${name}[ \\t]*=[^\\r\\n]*$`, 'gm'),
  };
}

function readEnvText(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
}

function extractEnvKey(filePath, name) {
  const { active, commented } = envLinePatterns(name);
  const text = readEnvText(filePath);
  return String(text.match(active)?.[1] || text.match(commented)?.[1] || '').trim();
}

// Turning the importer On uncomments the server key; Off comments it out.
// The browser key is served at runtime from /api/config/maps so toggling never
// edits client/.env or reloads the Vite dev server.
// The key value itself is never logged.
function applyEnvKey(filePath, name, enabled, key = '') {
  const original = readEnvText(filePath);
  const { active, commented, activeAll, commentedAll } = envLinePatterns(name);
  const savedKey = String(original.match(active)?.[1] || original.match(commented)?.[1] || key || '').trim();

  let text = original;
  if (enabled) {
    if (!savedKey) {
      throw new Error(`${name} is missing from ${path.basename(filePath)}. Add the key before switching On.`);
    }
    text = text.replace(commentedAll, '');
    if (active.test(text)) text = text.replace(activeAll, `${name}=${savedKey}`);
    else {
      if (text && !text.endsWith('\n')) text += '\r\n';
      text += `${name}=${savedKey}\r\n`;
    }
  } else {
    text = text.replace(activeAll, `# ${name}=${savedKey}`);
  }

  if (text !== original) fs.writeFileSync(filePath, text);
  return enabled ? savedKey : '';
}

function refreshRuntimeKey(key) {
  const next = String(key || '').trim();
  env.mapsApiKey = next;
  if (next) process.env.GOOGLE_MAPS_API_KEY = next;
  else delete process.env.GOOGLE_MAPS_API_KEY;
  env.integrations.maps = Boolean(next);
  env.integrations.pgLive = Boolean(
    (env.pg.liveProvider === 'google' && next) ||
    (env.pg.liveProvider === 'http' && env.pg.providerUrl)
  );
}

function persistKeyEnabled(enabled, key = '') {
  const next = Boolean(enabled);
  const serverKey = String(
    key || extractEnvKey(SERVER_ENV_PATH, SERVER_KEY_NAME) || configuredMapsApiKey || ''
  ).trim();
  if (next && !serverKey) {
    throw new Error('Google Maps key not found. Add GOOGLE_MAPS_API_KEY to server/.env, then switch On.');
  }
  applyEnvKey(SERVER_ENV_PATH, SERVER_KEY_NAME, next, serverKey);
  if (serverKey) configuredMapsApiKey = serverKey;
  refreshRuntimeKey(next ? serverKey : '');
  return next ? serverKey : '';
}

function hasApiKey() {
  return Boolean(env.mapsApiKey);
}

async function getRuntimeEnabled() {
  const setting = await SystemSetting.findOne({ key: TOGGLE_KEY }).select('value').lean();
  return setting ? Boolean(setting.value) : true;
}

async function setRuntimeEnabled(enabled, updatedBy) {
  const next = Boolean(enabled);
  persistKeyEnabled(next, env.mapsApiKey);
  await SystemSetting.findOneAndUpdate(
    { key: TOGGLE_KEY },
    {
      $set: {
        value: next,
        description: 'Google Places property importer and Maps key On/Off switch',
        group: 'integrations',
        updatedBy,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  logger.info(`Google importer turned ${next ? 'On' : 'Off'}; Maps key ${next ? 'enabled' : 'disabled'}.`);
  return next;
}

// Called on boot so the key files always match the saved switch state.
async function syncRuntimeKey() {
  const enabled = await getRuntimeEnabled();
  const key = extractEnvKey(SERVER_ENV_PATH, SERVER_KEY_NAME) || env.mapsApiKey;
  if (enabled && !key) {
    await SystemSetting.findOneAndUpdate(
      { key: TOGGLE_KEY },
      { $set: { value: false, description: 'Google Places property importer and Maps key On/Off switch', group: 'integrations' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    persistKeyEnabled(false, '');
    logger.info('Google Maps key was not found; importer left Off.');
    return false;
  }
  persistKeyEnabled(enabled, key);
  return enabled;
}

async function isEnabled() {
  return hasApiKey() && (await getRuntimeEnabled());
}

async function status() {
  const configured = hasApiKey();
  const enabled = await getRuntimeEnabled();
  const available = configured && enabled;
  return {
    configured,
    enabled,
    available,
    provider: available ? 'google-places' : configured ? 'paused' : 'disabled',
    label: available
      ? 'Google Places import available'
      : configured
        ? 'Google Places importer is paused'
        : 'Google Places key is disabled',
    note: available
      ? 'Search real places and save them as clearly labelled listings. Confirm price and availability with the property.'
      : configured
        ? 'The importer switch is Off. Turn it On to allow imports.'
        : 'Google Maps key is Off. Turn the switch On to enable the key and allow imports.',
  };
}

function findIndianLocation(text = '', selectedCity = '', selectedState = '') {
  const value = text.toLowerCase();
  const cityMatch = ALL_CITIES.find((c) => value.includes(c.city.toLowerCase()));
  const stateMatch = STATE_NAMES.find((s) => value.includes(s.toLowerCase()));
  const city = selectedCity || cityMatch?.city || '';
  const state = selectedState || stateMatch || cityMatch?.state || '';
  return { city, state };
}

function inferType(place, query) {
  const types = (place.types || []).map((t) => t.toLowerCase());
  const text = `${query || ''} ${place.displayName?.text || ''}`.toLowerCase();
  if (/pg|hostel|co-?living|paying guest|student room/.test(text) || types.includes('lodging')) return 'pg';
  if (/plot|land|site/.test(text) || types.includes('real_estate_agency') && /plot/.test(text)) return 'plot';
  if (/office|coworking|business centre|business center/.test(text)) return 'office';
  if (/shop|showroom|retail|storefront|commercial/.test(text)) return 'commercial';
  if (/villa/.test(text)) return 'villa';
  if (/bungalow/.test(text)) return 'bungalow';
  if (/house|home|independent/.test(text)) return 'house';
  return 'apartment';
}

function inferCategory(type, preferred) {
  if (type === 'plot') return 'sale';
  if (['office', 'commercial'].includes(type)) return 'commercial';
  if (type === 'pg') return 'rent';
  return preferred || 'rent';
}

function photoUrl(photo) {
  if (!photo?.name) return '';
  const name = String(photo.name).startsWith('places/') ? photo.name : `places/${photo.name}`;
  return `https://places.googleapis.com/v1/${name}/photo?maxWidthPx=1200&key=${encodeURIComponent(env.mapsApiKey)}`;
}

function normalize(place, options) {
  const title = String(place.displayName?.text || place.name || 'Google place').slice(0, 140);
  const formattedAddress = place.formattedAddress || '';
  const detected = findIndianLocation(`${formattedAddress} ${title} ${options.query}`, options.city, options.state);
  const type = options.type || inferType(place, options.query);
  const category = inferCategory(type, options.category);
  const photos = (place.photos || []).slice(0, 4).map((photo, index) => ({
    url: photoUrl(photo),
    caption: `Photo ${index + 1} from Google Places`,
    isCover: index === 0,
  })).filter((image) => image.url);
  const ratingNote = place.rating ? ` Google visitors rate it ${place.rating}/5 from ${place.userRatingCount || 0} ratings.` : '';

  return {
    placeId: place.id || place.name,
    title,
    description: `Real place data imported from Google Maps: ${formattedAddress || 'Address available on the linked map'}.${ratingNote} PropertyHub does not verify rent, room configuration or current availability from Google. Contact the property before booking.`,
    type,
    category,
    rent: 0,
    price: 0,
    priceOnRequest: true,
    deposit: 0,
    maintenanceCharge: 0,
    area: 0,
    bedrooms: 0,
    bathrooms: 0,
    balconies: 0,
    floorNumber: 0,
    totalFloors: 0,
    furnishing: 'unfurnished',
    parking: 0,
    petFriendly: false,
    amenities: [],
    availability: 'available',
    address: {
      line1: formattedAddress || `${detected.city || 'India'}, ${detected.state || 'India'}`,
      city: detected.city || 'India',
      state: detected.state || 'India',
      country: 'India',
      zip: '',
      landmark: place.googleMapsUri || '',
    },
    location: {
      type: 'Point',
      coordinates: [
        Number(place.location?.longitude) || 72.8777,
        Number(place.location?.latitude) || 19.076,
      ],
    },
    images: photos,
    nearby: [],
    source: {
      provider: 'google',
      label: 'Google Places listing',
      placeId: place.id || place.name,
      url: place.googleMapsUri || '',
      attribution: 'Place information and photographs from Google Maps Platform.',
      note: 'Real place data. Price, room configuration and availability must be confirmed with the property.',
      verified: false,
      importedAt: new Date(),
    },
  };
}

async function searchProperties({ query, limit = 8, city = '', state = '', type, category = 'rent' }) {
  if (!hasApiKey()) {
    throw new Error('Google Maps key is Off. Turn the importer On from Dashboard → Google import.');
  }
  if (!(await getRuntimeEnabled())) {
    throw new Error('Google importer is switched Off. Turn it On from Dashboard → Google import.');
  }
  const textQuery = [city, state, query, 'India'].filter(Boolean).join(' ');
  const response = await axios.post(
    SEARCH_URL,
    { textQuery, maxResultCount: Math.min(Number(limit) || 8, 20), languageCode: 'en' },
    {
      headers: {
        'X-Goog-Api-Key': env.mapsApiKey,
        'X-Goog-FieldMask': FIELD_MASK,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }
  );
  const places = response.data?.places || [];
  return places
    .filter((place) => {
      const address = place.formattedAddress || '';
      return /india|भारत/i.test(address) || Boolean(city || state);
    })
    .map((place) => normalize(place, { query, city, state, type, category }));
}

module.exports = {
  hasApiKey,
  getRuntimeEnabled,
  setRuntimeEnabled,
  syncRuntimeKey,
  isEnabled,
  status,
  searchProperties,
  normalize,
};
