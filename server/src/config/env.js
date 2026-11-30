'use strict';

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const bool = (v, d = false) => (v == null ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const int = (v, d) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : d;
};
const smtpAuth = process.env.SMTP_AUTH == null
  ? Boolean(process.env.SMTP_USER || process.env.SMTP_PASS)
  : bool(process.env.SMTP_AUTH);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: int(process.env.PORT, 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  serverUrl: process.env.SERVER_URL || 'http://localhost:5000',
  renderExternalUrl: process.env.RENDER_EXTERNAL_URL || '',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/propertyhub',

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'insecure-dev-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'insecure-dev-refresh-secret',
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
    refreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  },

  seedPassword: process.env.SEED_PASSWORD || 'PropertyHub@123',
  seedReset: bool(process.env.SEED_RESET, false),

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: int(process.env.SMTP_PORT, 587),
    // Set true for port 465 (implicit TLS); false for 587 (STARTTLS).
    secure: bool(process.env.SMTP_SECURE, false),
    auth: smtpAuth,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'PropertyHub <no-reply@propertyhub.local>',
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    currency: process.env.RAZORPAY_CURRENCY || 'INR',
    // Live keys are ignored unless this explicit opt-in is set. This prevents a
    // stray live key from charging real money during development or testing.
    allowLive: ['true', '1', 'yes', 'on'].includes(String(process.env.ALLOW_LIVE_RAZORPAY || '').toLowerCase()),
  },

  ai: {
    provider: String(process.env.AI_PROVIDER || 'auto').toLowerCase(),
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    timeoutMs: int(process.env.AI_TIMEOUT_MS, 12000),
  },

  gemini: {
    // GEMINI_API_KEY is the primary key; GEMINI_API_KEYS adds fallbacks for
    // rotation when a key hits its quota. All keys are tried in order.
    keys: [...new Set(
      [process.env.GEMINI_API_KEY, ...String(process.env.GEMINI_API_KEYS || '').split(',')]
        .map((key) => String(key || '').trim())
        .filter(Boolean)
    )],
    model: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
    // Tried in order when the configured model is busy or unavailable.
    fallbackModels: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    baseUrl: process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta',
  },

  mapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',

  pg: {
    // local = seeded MongoDB listings; google = Google Places (New); http = custom provider.
    liveProvider: String(process.env.PG_LIVE_PROVIDER || 'local').toLowerCase(),
    providerUrl: process.env.PG_PROVIDER_URL || '',
    providerKey: process.env.PG_PROVIDER_KEY || '',
    defaultRadiusKm: int(process.env.PG_DEFAULT_RADIUS_KM, 15),
  },

  rateLimit: {
    windowMinutes: int(process.env.RATE_LIMIT_WINDOW_MINUTES, 15),
    max: int(process.env.RATE_LIMIT_MAX, 600),
    authMax: int(process.env.AUTH_RATE_LIMIT_MAX, 30),
  },

  uploadDir: path.resolve(__dirname, '../../uploads'),
};

env.integrations = {
  email: Boolean(env.smtp.host && (!env.smtp.auth || (env.smtp.user && env.smtp.pass))),
  cloudinary: Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret),
  razorpay: Boolean(
    env.razorpay.keyId &&
    env.razorpay.keySecret &&
    (!env.razorpay.keyId.startsWith('rzp_live_') || env.razorpay.allowLive)
  ),
  ai: Boolean(env.ai.apiKey || env.gemini.keys.length),
  maps: Boolean(env.mapsApiKey),
  pgLive: Boolean(
    (env.pg.liveProvider === 'google' && env.mapsApiKey) ||
    (env.pg.liveProvider === 'http' && env.pg.providerUrl)
  ),
};

if (env.isProd) {
  const weak = [];
  if (!process.env.JWT_ACCESS_SECRET) weak.push('JWT_ACCESS_SECRET');
  if (!process.env.JWT_REFRESH_SECRET) weak.push('JWT_REFRESH_SECRET');
  if (!process.env.MONGODB_URI) weak.push('MONGODB_URI');
  if (weak.length) throw new Error(`Missing required production environment variables: ${weak.join(', ')}`);
}

module.exports = env;
