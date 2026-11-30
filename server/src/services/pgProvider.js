'use strict';

/* Optional live PG data providers. Local MongoDB listings remain the default. */

const axios = require('axios');
const env = require('../config/env');
const logger = require('../utils/logger');

const PROVIDER = env.pg.liveProvider;

function isEnabled() {
  if (PROVIDER === 'google') return Boolean(env.mapsApiKey);
  if (PROVIDER === 'http') return Boolean(env.pg.providerUrl);
  return false;
}

function info() {
  return {
    provider: isEnabled() ? PROVIDER : 'local',
    enabled: isEnabled(),
    configured: isEnabled(),
    label: PROVIDER === 'google' && env.mapsApiKey
      ? 'Live PG places via Google Maps'
      : PROVIDER === 'http' && env.pg.providerUrl
        ? 'Live listings via configured provider'
        : 'Demo PG listings (PropertyHub catalog)',
    note: isEnabled()
      ? 'Live place data. Availability, rent and room details must be confirmed with the property.'
      : 'Demo listings across India. Enable PG_LIVE_PROVIDER for real place results.',
  };
}

function normalizeHttp(item = {}) {
  const lat = Number(item.lat ?? item.latitude ?? item.location?.lat);
  const lng = Number(item.lng ?? item.longitude ?? item.location?.lng);
  return {
    id: String(item.id || item.externalId || item.url || item.name || ''),
    name: String(item.name || item.title || 'PG accommodation'),
    address: String(item.address || item.formattedAddress || ''),
    city: String(item.city || ''),
    state: String(item.state || ''),
    rent: Number(item.rent ?? item.monthlyRent ?? item.price ?? 0) || 0,
    roomType: item.roomType || '',
    genderPolicy: item.genderPolicy || item.gender || '',
    food: item.food || '',
    rating: Number(item.rating || 0) || 0,
    reviews: Number(item.reviews ?? item.userRatingCount ?? 0) || 0,
    url: String(item.url || item.googleMapsUri || ''),
    photoUrl: String(item.photoUrl || item.photo || ''),
    lat: Number.isFinite(lat) ? lat : undefined,
    lng: Number.isFinite(lng) ? lng : undefined,
    source: 'live-provider',
    sourceLabel: 'Live listing from partner provider',
    verified: Boolean(item.verified),
  };
}

async function searchGoogle({ query, city, state, lat, lng, radiusKm }) {
  const textQuery = [query, 'PG paying guest co-living', city, state].filter(Boolean).join(' ');
  const body = {
    textQuery,
    maxResultCount: 12,
    ...(Number.isFinite(lat) && Number.isFinite(lng)
      ? { locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: Math.max(500, Number(radiusKm || env.pg.defaultRadiusKm) * 1000) } } }
      : {}),
  };
  const { data } = await axios.post(
    'https://places.googleapis.com/v1/places:searchText',
    body,
    {
      headers: {
        'X-Goog-Api-Key': env.mapsApiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.googleMapsUri,places.location',
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }
  );
  return (data.places || []).map((p) => ({
    id: p.id || p.googleMapsUri,
    name: p.displayName?.text || 'PG accommodation',
    address: p.formattedAddress || '',
    city: city || '',
    state: state || '',
    rent: 0,
    roomType: '',
    genderPolicy: '',
    food: '',
    rating: Number(p.rating || 0) || 0,
    reviews: Number(p.userRatingCount || 0) || 0,
    url: p.googleMapsUri || '',
    photoUrl: '',
    lat: p.location?.latitude,
    lng: p.location?.longitude,
    source: 'google-places',
    sourceLabel: 'Live place on Google Maps',
    verified: false,
  }));
}

async function searchHttp({ query, city, state, lat, lng, radiusKm, filters }) {
  const { data } = await axios.post(
    env.pg.providerUrl,
    { query, city, state, lat, lng, radiusKm: Number(radiusKm || env.pg.defaultRadiusKm), filters },
    {
      headers: {
        'Content-Type': 'application/json',
        ...(env.pg.providerKey ? { Authorization: `Bearer ${env.pg.providerKey}` } : {}),
      },
      timeout: 15000,
    }
  );
  const results = Array.isArray(data) ? data : data.results || data.data || [];
  return results.map(normalizeHttp);
}

async function search(params) {
  if (!isEnabled()) return { ...info(), listings: [], error: null };
  try {
    const listings = PROVIDER === 'google' ? await searchGoogle(params) : await searchHttp(params);
    return { ...info(), listings, error: null };
  } catch (err) {
    logger.warn(`Live PG provider (${PROVIDER}) failed: ${err.response?.data?.error?.message || err.message}`);
    return { ...info(), listings: [], error: 'Live provider is unavailable right now. Showing catalog listings instead.' };
  }
}

module.exports = { info, isEnabled, search };
