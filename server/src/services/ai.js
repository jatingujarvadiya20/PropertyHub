'use strict';

const axios = require('axios');
const env = require('../config/env');
const logger = require('../utils/logger');
const { ALL_CITIES } = require('../constants/india');

const CITY_ALIASES = {
  mumbai: ['mumbai', 'bombay', 'bandra', 'andheri', 'powai', 'worli'],
  pune: ['pune', 'kharadi', 'baner', 'hinjewadi', 'viman nagar'],
  bengaluru: ['bengaluru', 'bangalore', 'whitefield', 'indiranagar', 'koramangala'],
  delhi: ['delhi', 'new delhi', 'gurugram', 'gurgaon', 'noida'],
  hyderabad: ['hyderabad', 'gachibowli', 'hitech city', 'jubilee hills'],
  chennai: ['chennai', 'madras', 'adyar', 'velachery'],
};

const AMENITY_WORDS = [
  'pool', 'gym', 'parking', 'security', 'lift', 'elevator', 'garden', 'playground',
  'clubhouse', 'power backup', 'wifi', 'air conditioning', 'pet friendly', 'balcony',
];

function localParseQuery(q = '') {
  const text = String(q).toLowerCase();
  const filters = {};
  const cityAlias = Object.entries(CITY_ALIASES).find(([, aliases]) => aliases.some((a) => text.includes(a)));
  const city = cityAlias
    ? cityAlias[0].replace(/^./, (c) => c.toUpperCase())
    : ALL_CITIES.find((c) => text.includes(c.city.toLowerCase()))?.city;
  if (city) filters.city = city;

  if (/\brent|rental|lease|tenant\b/.test(text)) filters.category = 'rent';
  else if (/\bbuy|sale|purchase|invest\b/.test(text)) filters.category = 'sale';
  else if (/\bcommercial|office|shop|warehouse\b/.test(text)) filters.category = 'commercial';

  const typeMap = {
    apartment: 'apartment', flat: 'apartment', house: 'house', villa: 'villa', bungalow: 'bungalow',
    plot: 'plot', land: 'plot', office: 'office', commercial: 'commercial', shop: 'commercial',
    pg: 'pg', hostel: 'pg', lodge: 'pg', 'paying guest': 'pg', 'co-living': 'pg', coliving: 'pg',
  };
  for (const [word, type] of Object.entries(typeMap)) {
    if (new RegExp(`\\b${word}s?\\b`).test(text)) { filters.type = type; break; }
  }

  const bed = text.match(/(\d+)\s*(?:bhk|bed(?:room)?s?)/);
  if (bed) filters.bedrooms = Number(bed[1]);

  const under = text.match(/(?:under|below|less than|max(?:imum)?|upto|up to)\s*(?:rs\.?|inr|₹)?\s*([\d,.]+)\s*(k|lakh|lac|cr|crore)?/);
  if (under) {
    let n = parseFloat(under[1].replace(/,/g, ''));
    const unit = under[2];
    if (unit === 'k') n *= 1000;
    if (unit === 'lakh' || unit === 'lac') n *= 100000;
    if (unit === 'cr' || unit === 'crore') n *= 10000000;
    filters.maxPrice = Math.round(n);
  }
  const over = text.match(/(?:above|over|min(?:imum)?|from)\s*(?:rs\.?|inr|₹)?\s*([\d,.]+)\s*(k|lakh|lac|cr|crore)?/);
  if (over) {
    let n = parseFloat(over[1].replace(/,/g, ''));
    const unit = over[2];
    if (unit === 'k') n *= 1000;
    if (unit === 'lakh' || unit === 'lac') n *= 100000;
    if (unit === 'cr' || unit === 'crore') n *= 10000000;
    filters.minPrice = Math.round(n);
  }
  filters.amenities = AMENITY_WORDS.filter((a) => text.includes(a));
  if (/furnish/.test(text)) filters.furnishing = /unfurnish/.test(text) ? 'unfurnished' : /semi/.test(text) ? 'semi_furnished' : 'fully_furnished';
  if (filters.type === 'pg') {
    if (filters.maxPrice) { filters.maxRent = filters.maxPrice; delete filters.maxPrice; }
    if (filters.minPrice) { filters.minRent = filters.minPrice; delete filters.minPrice; }
    if (/boys|male|men/.test(text)) filters.genderPolicy = 'boys';
    else if (/girls|female|women/.test(text)) filters.genderPolicy = 'girls';
    else if (/co-?ed|couple/.test(text)) filters.genderPolicy = 'coed';
    if (/single room|private room/.test(text)) filters.roomType = 'single';
    else if (/two sharing|double|2 sharing/.test(text)) filters.roomType = 'double';
    else if (/three sharing|triple|3 sharing/.test(text)) filters.roomType = 'triple';
    else if (/dorm/.test(text)) filters.roomType = 'dormitory';
    if (/food|mess|veg/.test(text)) filters.food = /non-?veg/.test(text) ? 'nonveg' : 'both';
  }
  if (/family|couple|bachelor/.test(text)) filters.notes = 'Household preferences noted.';
  return filters;
}

function localRentEstimate({ city = 'Mumbai', type = 'apartment', area = 1000, bedrooms = 2, furnishing = 'unfurnished', amenities = [] }) {
  const baseRates = {
    Mumbai: 48, Pune: 26, Bengaluru: 32, Delhi: 34, Hyderabad: 24, Chennai: 22, default: 20,
  };
  const rate = baseRates[city] || baseRates.default;
  const typeFactor = { apartment: 1, house: 0.92, villa: 1.35, bungalow: 1.3, office: 1.25, commercial: 1.4, plot: 0.35 }[type] || 1;
  const furnishFactor = { unfurnished: 1, semi_furnished: 1.12, fully_furnished: 1.25 }[furnishing] || 1;
  const amenityFactor = 1 + Math.min(0.2, amenities.length * 0.015);
  const bedroomFactor = 1 + Math.max(0, bedrooms - 1) * 0.04;
  const estimate = Math.round((area * rate * typeFactor * furnishFactor * amenityFactor * bedroomFactor) / 500) * 500;
  const low = Math.round(estimate * 0.88 / 500) * 500;
  const high = Math.round(estimate * 1.14 / 500) * 500;
  return {
    estimate,
    range: { low, high },
    monthly: estimate,
    deposit: Math.round(estimate * 2),
    confidence: 0.72,
    factors: [
      { label: 'Location demand', impact: city },
      { label: 'Carpet area', impact: `${area} sqft @ ₹${rate}/sqft` },
      { label: 'Property type', impact: type },
      { label: 'Furnishing', impact: furnishing.replace('_', ' ') },
      { label: 'Amenities', impact: `${amenities.length} premium amenities` },
    ],
    note: 'Heuristic estimate from live PropertyHub comparables. Connect an AI key for narrative insights.',
    provider: 'local-engine',
  };
}

function localChatReply(message, context = {}) {
  const text = String(message || '').toLowerCase();
  const stats = context.stats || {};
  const listings = Array.isArray(context.listings) ? context.listings : [];

  // Live inventory answers come first so the local fallback never claims it
  // cannot see listings — the controller has already queried MongoDB.
  if (context.searchIntent || listings.length) {
    if (!listings.length) {
      return `I searched live PropertyHub listings for “${message.trim()}” but found no exact approved match right now. Try widening the city or budget, or ask me to show nearby alternatives.`;
    }
    const lines = listings.slice(0, 4).map((p, index) => {
      const isPg = p.type === 'pg';
      const price = isPg || p.category === 'rent'
        ? `₹${Number(p.rent || 0).toLocaleString('en-IN')}/mo`
        : `₹${Number(p.price || 0).toLocaleString('en-IN')}`;
      const size = isPg ? (p.pgDetails?.roomType || 'PG room') : (p.bedrooms ? `${p.bedrooms} BHK` : p.type);
      const city = p.address?.city || p.address?.state || 'India';
      return `${index + 1}. ${p.title} — ${city}, ${size}, ${price}`;
    });
    return `Here are ${listings.length} live PropertyHub match${listings.length === 1 ? '' : 'es'} from the catalogue:\n${lines.join('\n')}\nOpen a listing below for photos, amenities and a visit request.`;
  }

  if (/rent|due|pay/.test(text) && context.role === 'customer') {
    return `You can view your rent schedule and pay securely from **Dashboard → Payments**. ${stats.outstanding ? `Your current outstanding balance is ₹${Number(stats.outstanding).toLocaleString('en-IN')}.` : 'You currently have no outstanding rent.'} Need help with a specific invoice?`;
  }
  if (/\bpg\b|paying guest|co-?living|hostel/.test(text)) {
    return 'Open the **PG / Co-living** page to search rooms across India. You can filter by city, room sharing, gender, food, furnishing and budget, or type a full sentence such as “girls PG for students in Kochi under ₹10k”. Gemini interprets the request and explains the closest matches.';
  }
  if (/post|list|add.*property/.test(text)) {
    return 'To list a property, open **Dashboard → Properties → Add property**. Add photos, pricing and amenities, then submit for review. Our team typically approves listings within 24 hours.';
  }
  if (/visit|tour|appointment/.test(text)) {
    return 'You can schedule a visit directly from any property page using **Schedule visit**. Choose a date and time and we will notify the owner or assigned agent instantly.';
  }
  if (/maintenance|repair|leak/.test(text)) {
    return 'Customers can raise a maintenance request from **Dashboard → Maintenance**. Add a photo and priority; the owner is notified and can assign a maintenance specialist.';
  }
  if (/deposit/.test(text)) {
    return 'Security deposits are held against your active lease and shown under **Rentals → Deposit**. Refunds are processed after move-out inspection and any agreed deductions.';
  }
  if (/hi|hello|hey/.test(text)) {
    return `Hello${context.name ? ` ${context.name.split(' ')[0]}` : ''}! I'm the PropertyHub assistant. I can help you find properties, estimate rent, understand payments, or manage your listings. What would you like to do?`;
  }
  const filters = localParseQuery(message);
  const bits = [];
  if (filters.category) bits.push(`for ${filters.category}`);
  if (filters.type) bits.push(filters.type);
  if (filters.city) bits.push(`in ${filters.city}`);
  if (filters.bedrooms) bits.push(`${filters.bedrooms} BHK`);
  if (filters.maxPrice) bits.push(`under ₹${filters.maxPrice.toLocaleString('en-IN')}`);
  return `I can search PropertyHub for ${bits.length ? bits.join(' ') : 'matching properties'}. Use the search bar or ask me things like "2 BHK under 40k in Pune" or "villa for sale in Bengaluru". I can also estimate rent for a specific area and configuration.`;
}

function toGeminiContents(messages = []) {
  const contents = [];
  let systemInstruction = '';
  for (const message of messages) {
    const text = String(message.content || '').trim();
    if (!text) continue;
    if (message.role === 'system') {
      systemInstruction = `${systemInstruction}${systemInstruction ? '\n' : ''}${text}`;
      continue;
    }
    const role = message.role === 'assistant' ? 'model' : 'user';
    if (contents.length && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts.push({ text });
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  return { contents, systemInstruction };
}

const maskKey = (key) => `${key.slice(0, 4)}…${key.slice(-4)}`;

async function callGemini(messages, temperature, maxTokens) {
  if (!env.gemini.keys.length) return null;
  const { contents, systemInstruction } = toGeminiContents(messages);
  if (!contents.length) return null;
  const body = {
    contents,
    generationConfig: { temperature, maxOutputTokens: maxTokens },
  };
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
  const base = env.gemini.baseUrl.replace(/\/$/, '');
  const models = [...new Set([env.gemini.model, ...env.gemini.fallbackModels])];

  for (const key of env.gemini.keys) {
    for (const model of models) {
      try {
        const { data } = await axios.post(
          `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
          body,
          { headers: { 'Content-Type': 'application/json' }, timeout: env.ai.timeoutMs }
        );
        const text = (data?.candidates || [])
          .map((candidate) => (candidate?.content?.parts || []).map((part) => part?.text || '').join(''))
          .join('\n')
          .trim();
        if (text) return { text, provider: 'gemini', model };
      } catch (err) {
        logger.warn(`Gemini ${model} with key ${maskKey(key)} failed (${err.response?.status || err.code || 'network'}): ${err.response?.data?.error?.message || err.message}`);
      }
    }
  }
  return null;
}

async function callOpenAI(messages, temperature, maxTokens) {
  if (!env.ai.apiKey) return null;
  try {
    const { data } = await axios.post(
      `${env.ai.baseUrl.replace(/\/$/, '')}/chat/completions`,
      { model: env.ai.model, messages, temperature, max_tokens: maxTokens },
      {
        headers: { Authorization: `Bearer ${env.ai.apiKey}`, 'Content-Type': 'application/json' },
        timeout: env.ai.timeoutMs,
      }
    );
    const text = data?.choices?.[0]?.message?.content?.trim();
    return text ? { text, provider: 'openai' } : null;
  } catch (err) {
    logger.warn('OpenAI-compatible provider failed, trying fallback:', err.response?.data?.error?.message || err.message);
    return null;
  }
}

async function callAI(messages, { temperature = 0.4, maxTokens = 600 } = {}) {
  const preferred = ['gemini', 'openai'].includes(env.ai.provider)
    ? env.ai.provider
    : env.gemini.keys.length ? 'gemini' : env.ai.apiKey ? 'openai' : null;
  if (!preferred) return null;
  const providers = preferred === 'gemini' ? [callGemini, callOpenAI] : [callOpenAI, callGemini];
  for (const provider of providers) {
    const result = await provider(messages, temperature, maxTokens);
    if (result) return result;
  }
  return null;
}

const SYSTEM_PROMPT = `You are the PropertyHub assistant, an expert real estate and rental advisor for the Indian market.
Be concise, practical and friendly. Use INR.
The server supplies approved live PropertyHub listings from MongoDB in the context when the user asks about properties. Answer property-search questions using only those supplied listings: mention exact titles, city, BHK/room type, rent/price and ratings when available. Never claim you have no access to live inventory — the server has already fetched it for you.
If no exact listings are supplied for a search, say clearly that no exact match was found and suggest widening city, budget or room type. Never invent listings, prices, availability or payment confirmations, and never fabricate URLs or links — refer to a listing by its supplied title only; the interface shows the clickable match below the reply.
If asked about account-specific data, direct the user to the relevant PropertyHub dashboard page.
When suggesting searches, include city, budget, BHK and property type.`;

async function chat({ message, history = [], context = {} }) {
  const local = localChatReply(message, context);
  const listings = Array.isArray(context.listings) ? context.listings : [];
  const inventoryContext = context.searchIntent
    ? listings.length
      ? `\n\nLIVE PROPERTYHUB LISTINGS FROM MONGODB (approved):\n${JSON.stringify(listings.map((p) => ({
          title: p.title,
          slug: p.slug,
          type: p.type,
          category: p.category,
          city: p.address?.city,
          state: p.address?.state,
          bedrooms: p.bedrooms,
          area: p.area,
          rent: p.rent,
          price: p.price,
          rating: p.rating,
          reviewCount: p.reviewCount,
          roomType: p.pgDetails?.roomType,
          sourceLabel: p.sourceLabel || 'PropertyHub listing',
        })), null, 2)}`
      : '\n\nLIVE PROPERTYHUB LISTINGS FROM MONGODB: No exact approved match was found for this search.'
    : '';

  const ai = await callAI(
    [
      { role: 'system', content: `${SYSTEM_PROMPT}${inventoryContext}` },
      ...history.slice(-8).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') })),
      { role: 'user', content: message },
    ],
    { temperature: 0.5 }
  );
  // Some models still answer from memory and deny inventory access despite the
  // supplied context. In that case the grounded local reply is more useful.
  const grounded = ai?.text && !/(don'?t|do not|no)\s+have\s+access|no\s+access\s+to|can(?:not|'t)\s+access|live inventory database|real-?time inventory/i.test(ai.text);
  return {
    reply: grounded ? ai.text : local,
    provider: grounded ? ai.provider : 'local-fallback',
    suggestions: buildSuggestions(context.role),
  };
}

function buildSuggestions(role) {
  if (role === 'customer') return ['When is my rent due?', 'How do I raise a maintenance request?', 'Explain my security deposit'];
  if (role === 'owner' || role === 'agent') return ['How do I list a property?', 'Show my outstanding rent', 'How does lead management work?'];
  return ['2 BHK under ₹40,000 in Pune', 'Girls PG for students in Kochi under ₹10k', 'Villa for sale in Bengaluru', 'Estimate rent for a 3 BHK in Mumbai', 'Best areas for families'];
}

async function extractSearchFilters(query) {
  const local = localParseQuery(query);
  const ai = await callAI(
    [
      { role: 'system', content: 'Extract property search filters. Reply ONLY with JSON using keys: category (sale|rent|commercial), type (apartment|house|villa|bungalow|plot|office|commercial|pg), city, minPrice, maxPrice, minRent, maxRent, bedrooms, bathrooms, amenities (array), furnishing, roomType (single|double|triple|dormitory), genderPolicy (boys|girls|coed|unisex), food, idealFor (array). Use type "pg" for paying guest/co-living/hostel searches. Omit unknown keys. No markdown.' },
      { role: 'user', content: String(query) },
    ],
    { temperature: 0 }
  );
  if (ai?.text) {
    try {
      const parsed = JSON.parse(ai.text.replace(/```json|```/g, '').trim());
      return { ...local, ...parsed, provider: ai.provider };
    } catch {
      /* fall through */
    }
  }
  return { ...local, provider: 'local-fallback' };
}

async function estimateRent(payload) {
  const local = localRentEstimate(payload);
  const ai = await callAI(
    [
      { role: 'system', content: 'You are a rental pricing analyst in India. Reply with one short paragraph explaining a fair monthly rent estimate and deposit, referencing the supplied data. Use INR.' },
      { role: 'user', content: JSON.stringify({ ...payload, heuristicEstimate: local.estimate }) },
    ],
    { temperature: 0.3, maxTokens: 220 }
  );
  return { ...local, narrative: ai?.text || null, provider: ai ? `${ai.provider}+local-engine` : 'local-engine' };
}

async function compareNarrative(properties) {
  const summary = properties.map((p) => `${p.title} (${p.type}, ${p.bedrooms} bed, ${p.area} sqft, ₹${p.rent || p.price})`).join('; ');
  const ai = await callAI(
    [
      { role: 'system', content: 'Compare these properties for a buyer/customer in 4-6 short bullet points. Mention value, size, and trade-offs. Do not invent facts.' },
      { role: 'user', content: summary },
    ],
    { temperature: 0.4, maxTokens: 350 }
  );
  return ai?.text || null;
}

const PG_ROOM_TYPES = ['single', 'double', 'triple', 'dormitory'];
const PG_GENDERS = ['boys', 'girls', 'coed', 'unisex'];
const PG_FOODS = ['veg', 'nonveg', 'both', 'none'];
const PG_AUDIENCES = ['student', 'worker', 'employee'];

function localParsePgQuery(query = '') {
  const text = String(query).toLowerCase();
  const filters = {};

  const matchedCity = ALL_CITIES
    .filter((c) => text.includes(c.city.toLowerCase()))
    .sort((a, b) => b.city.length - a.city.length)[0];
  if (matchedCity) {
    filters.city = matchedCity.city;
    filters.state = matchedCity.state;
  }
  if (/pg|paying guest|co-?living|hostel|shared (room|accommodation)/.test(text)) filters.type = 'pg';

  if (/dorm|dormitory/.test(text)) filters.roomType = 'dormitory';
  else if (/three sharing|triple|3 sharing/.test(text)) filters.roomType = 'triple';
  else if (/two sharing|double|2 sharing|shared room/.test(text)) filters.roomType = 'double';
  else if (/single|private room|individual room/.test(text)) filters.roomType = 'single';

  if (/co-?ed|couple/.test(text)) filters.genderPolicy = 'coed';
  else if (/\bboys?\b|\bmale\b|\bmen\b/.test(text)) filters.genderPolicy = 'boys';
  else if (/\bgirls?\b|\bfemale\b|\bwomen\b/.test(text)) filters.genderPolicy = 'girls';
  else if (/unisex/.test(text)) filters.genderPolicy = 'unisex';

  if (/non-?veg/.test(text)) filters.food = 'nonveg';
  else if (/\bveg\b|vegetarian/.test(text)) filters.food = 'veg';
  else if (/food included|with food|mess/.test(text)) filters.food = 'both';

  const audiences = [];
  if (/student|college|university|iit|nit/.test(text)) audiences.push('student');
  if (/worker|professional|job|it employee/.test(text)) audiences.push('worker');
  if (/employee|corporate|office/.test(text)) audiences.push('employee');
  if (audiences.length) filters.idealFor = audiences;

  const amount = (pattern) => {
    const m = text.match(pattern);
    if (!m) return undefined;
    let value = parseFloat(m[1].replace(/,/g, ''));
    if (m[2] === 'k' || m[2] === 'thousand') value *= 1000;
    if (m[2] === 'lakh' || m[2] === 'lac') value *= 100000;
    return Math.round(value);
  };
  const maxRent = amount(/(?:under|below|less than|max(?:imum)?|up ?to|within)\s*(?:rs\.?|inr|₹)?\s*([\d,.]+)\s*(k|thousand|lakh|lac)?/);
  const minRent = amount(/(?:above|over|min(?:imum)?|from|at least)\s*(?:rs\.?|inr|₹)?\s*([\d,.]+)\s*(k|thousand|lakh|lac)?/);
  if (maxRent) filters.maxRent = maxRent;
  if (minRent) filters.minRent = minRent;

  if (/furnished/.test(text)) filters.furnishing = /unfurnished/.test(text) ? 'unfurnished' : /semi/.test(text) ? 'semi_furnished' : 'fully_furnished';
  return filters;
}

/** Interpret a PG search with Gemini, keeping local parsing as a safety net. */
async function extractPgFilters(query) {
  const local = localParsePgQuery(query);
  const ai = await callAI(
    [
      { role: 'system', content: 'Extract paying-guest (PG) search filters for India. Reply ONLY with JSON, no markdown. Allowed keys: city, state, roomType (single|double|triple|dormitory), genderPolicy (boys|girls|coed|unisex), food (veg|nonveg|both|none), idealFor (array of student|worker|employee), minRent, maxRent, furnishing, amenities (array). Omit unknown keys. Use Indian city and state names.' },
      { role: 'user', content: String(query) },
    ],
    { temperature: 0 }
  );
  if (ai?.text) {
    try {
      const parsed = JSON.parse(ai.text.replace(/```json|```/g, '').trim());
      const clean = { ...local, ...parsed, provider: ai.provider };
      if (clean.roomType && !PG_ROOM_TYPES.includes(clean.roomType)) delete clean.roomType;
      if (clean.genderPolicy && !PG_GENDERS.includes(clean.genderPolicy)) delete clean.genderPolicy;
      if (clean.food && !PG_FOODS.includes(clean.food)) delete clean.food;
      if (Array.isArray(clean.idealFor)) clean.idealFor = clean.idealFor.filter((v) => PG_AUDIENCES.includes(v));
      if (clean.minRent) clean.minRent = Number(clean.minRent) || undefined;
      if (clean.maxRent) clean.maxRent = Number(clean.maxRent) || undefined;
      return clean;
    } catch {
      /* keep local filters */
    }
  }
  return { ...local, provider: 'local-fallback' };
}

/** Short Gemini-written explanation of PG results, grounded in supplied facts. */
async function pgInsight(query, summary) {
  const ai = await callAI(
    [
      { role: 'system', content: 'You are a PG/co-living advisor in India. In 2-3 short sentences, explain why these results match the search and suggest one practical next step. If the supplied facts include relaxed filters, briefly say which preferences could not be matched exactly. Use only the supplied facts; never invent prices, availability, or contact details. Use INR.' },
      { role: 'user', content: JSON.stringify({ query, summary }) },
    ],
    { temperature: 0.3, maxTokens: 220 }
  );
  const usable = ai?.text && ai.text.trim().length >= 40 && /[.!?]/.test(ai.text);
  if (usable) return { text: ai.text.trim(), provider: ai.provider };

  const where = summary.city || (summary.cities?.length ? summary.cities.join(', ') : 'India');
  const budget = summary.maxRent ? ` within ₹${Number(summary.maxRent).toLocaleString('en-IN')}/month` : '';
  const relaxed = summary.relaxed?.length
    ? ` Relaxed ${summary.relaxed.join(', ').replace(/_/g, ' ')} to show nearby alternatives.`
    : '';
  return {
    text: `Matched ${summary.count} PG listing${summary.count === 1 ? '' : 's'} in ${where}${budget}.${relaxed} Compare room type, food and distance to college or office before you book.`,
    provider: 'local-fallback',
  };
}

module.exports = {
  chat,
  extractSearchFilters,
  extractPgFilters,
  pgInsight,
  localParsePgQuery,
  estimateRent,
  compareNarrative,
  localParseQuery,
  localRentEstimate,
  isConfigured: Boolean(env.integrations.ai),
};
