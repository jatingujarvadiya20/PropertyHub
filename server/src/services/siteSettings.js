'use strict';

/* Public site details and the super-admin site maintenance window.
 * Maintenance auto-closes when its end time passes; the authoritative check
 * happens here so it works even when no browser is open. */

const SystemSetting = require('../models/SystemSetting');
const audit = require('../utils/audit');
const logger = require('../utils/logger');

const PUBLIC_KEYS = [
  'site.name',
  'site.tagline',
  'site.description',
  'site.copyright',
  'contact.email',
  'contact.phone',
  'contact.address',
  'contact.hours',
  'rent.graceDays',
];

const DEFAULTS = [
  { key: 'site.name', value: 'PropertyHub', description: 'Public site name', group: 'general' },
  { key: 'site.tagline', value: 'Smart Real Estate & Rental Ecosystem', description: 'Short tagline shown in the dashboard and auth pages', group: 'general' },
  { key: 'site.description', value: 'A smarter way to buy, rent and manage property — verified listings, digital agreements, secure rent payments and real-time maintenance.', description: 'Public description shown across the website', group: 'general' },
  { key: 'site.copyright', value: 'PropertyHub Technologies Pvt. Ltd. All rights reserved.', description: 'Footer copyright text', group: 'general' },
  { key: 'contact.email', value: 'hello@propertyhub.dev', description: 'Support email', group: 'contact' },
  { key: 'contact.phone', value: '+91 22 4000 1200', description: 'Support phone', group: 'contact' },
  { key: 'contact.address', value: 'Level 6, One BKC, Bandra Kurla Complex, Mumbai 400051', description: 'Registered office', group: 'contact' },
  { key: 'contact.hours', value: 'Mon–Sat, 9:00–19:00 IST', description: 'Support hours', group: 'contact' },
  { key: 'siteMaintenance.enabled', value: false, description: 'Turn scheduled site maintenance on or off', group: 'system' },
  { key: 'siteMaintenance.date', value: '', description: 'Maintenance date (YYYY-MM-DD, IST)', group: 'system' },
  { key: 'siteMaintenance.startTime', value: '14:00', description: 'Maintenance start time (IST, 24-hour)', group: 'system' },
  { key: 'siteMaintenance.endTime', value: '14:30', description: 'Maintenance end time (IST, 24-hour). Maintenance removes itself after this time.', group: 'system' },
  { key: 'siteMaintenance.message', value: 'We are performing scheduled maintenance. Service will resume shortly.', description: 'Message shown to visitors during maintenance', group: 'system' },
  { key: 'siteMaintenance.autoClosedAt', value: '', description: 'Timestamp when the last window auto-closed', group: 'system' },
];

function asString(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function asBoolean(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
  return Boolean(value);
}

function istDateTime(date, time) {
  const d = asString(date);
  const t = asString(time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(t)) return null;
  const parsed = new Date(`${d}T${t}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function readMap() {
  const rows = await SystemSetting.find({}).lean();
  const map = {};
  rows.forEach((row) => { map[row.key] = row.value; });
  return map;
}

function maintenanceState(map, now = new Date()) {
  const enabled = asBoolean(map['siteMaintenance.enabled']);
  const startsAt = istDateTime(map['siteMaintenance.date'], map['siteMaintenance.startTime']);
  const endsAt = istDateTime(map['siteMaintenance.date'], map['siteMaintenance.endTime']);
  const validWindow = Boolean(startsAt && endsAt && endsAt.getTime() > startsAt.getTime());
  const active = enabled && validWindow && now >= startsAt && now < endsAt;
  return {
    enabled,
    active,
    startsAt: startsAt ? startsAt.toISOString() : null,
    endsAt: endsAt ? endsAt.toISOString() : null,
    message: asString(map['siteMaintenance.message']) || DEFAULTS.find((d) => d.key === 'siteMaintenance.message').value,
    autoOff: true,
    autoClosedAt: asString(map['siteMaintenance.autoClosedAt']) || null,
    secondsRemaining: active ? Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / 1000)) : 0,
  };
}

async function ensureDefaults() {
  for (const item of DEFAULTS) {
    await SystemSetting.updateOne(
      { key: item.key },
      { $setOnInsert: { value: item.value, description: item.description, group: item.group } },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
}

// Authoritative auto-off. Safe to call on boot, on requests and from cron.
async function syncExpired() {
  const map = await readMap();
  const state = maintenanceState(map);
  if (!state.enabled || !state.endsAt || state.endsAt > new Date().toISOString() || state.autoClosedAt) return state;

  await SystemSetting.updateOne(
    { key: 'siteMaintenance.enabled' },
    { $set: { value: false } },
    { upsert: true, setDefaultsOnInsert: true }
  );
  await SystemSetting.updateOne(
    { key: 'siteMaintenance.autoClosedAt' },
    { $set: { value: new Date().toISOString(), description: 'Timestamp when the last window auto-closed', group: 'system' } },
    { upsert: true, setDefaultsOnInsert: true }
  );
  await audit(null, {
    action: 'admin.site_maintenance_auto_ended',
    entity: 'SystemSetting',
    description: 'Scheduled site maintenance ended automatically at the configured end time',
  });
  logger.info('Scheduled site maintenance ended automatically.');
  return maintenanceState(await readMap());
}

const SITE_LIMITS = {
  'site.name': { label: 'Site name', max: 60, required: true },
  'site.tagline': { label: 'Tagline', max: 120, required: true },
  'site.description': { label: 'Site description', max: 500, required: true },
  'site.copyright': { label: 'Footer copyright', max: 160 },
  'contact.email': { label: 'Support email', max: 120, required: true },
  'contact.phone': { label: 'Support phone', max: 30, required: true },
  'contact.address': { label: 'Office address', max: 200, required: true },
  'contact.hours': { label: 'Support hours', max: 80 },
};

const DISABLED_FEE_KEYS = [
  'platform.feePercent',
  'platform.commissionPercent',
  'payments.subscriptionFee',
  'payments.listingFee',
];

function prepareSettings(items, userId) {
  if (!Array.isArray(items)) return [];
  const prepared = items
    .filter((item) => item && asString(item.key))
    .map((item) => {
      const key = asString(item.key);
      if (DISABLED_FEE_KEYS.includes(key)) {
        throw new Error('PropertyHub does not charge platform, subscription or listing fees. This setting is disabled.');
      }
      let value = item.value;
      const rule = SITE_LIMITS[key];
      if (rule) {
        value = asString(value);
        if (rule.required && !value) throw new Error(`${rule.label} cannot be empty.`);
        if (value.length > rule.max) throw new Error(`${rule.label} must be ${rule.max} characters or fewer.`);
        if (key === 'contact.email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Enter a valid support email.');
      }
      if (key === 'siteMaintenance.enabled') value = asBoolean(value);
      if (['siteMaintenance.date', 'siteMaintenance.startTime', 'siteMaintenance.endTime', 'siteMaintenance.message'].includes(key)) value = asString(value);
      return {
        key,
        value,
        description: item.description,
        group: item.group || 'general',
        updatedBy: userId,
      };
    });

  const maintenanceKeys = prepared.filter((item) => item.key.startsWith('siteMaintenance.'));
  if (!maintenanceKeys.length) return prepared;

  const map = {};
  maintenanceKeys.forEach((item) => { map[item.key] = item.value; });
  const enabled = asBoolean(map['siteMaintenance.enabled']);
  const date = asString(map['siteMaintenance.date']);
  const startTime = asString(map['siteMaintenance.startTime']);
  const endTime = asString(map['siteMaintenance.endTime']);
  const startsAt = istDateTime(date, startTime);
  const endsAt = istDateTime(date, endTime);

  if (enabled) {
    if (!startsAt || !endsAt) throw new Error('Enter a valid maintenance date, start time and end time.');
    if (endsAt <= startsAt) throw new Error('Maintenance end time must be after the start time.');
    if (endsAt.getTime() <= Date.now()) throw new Error('Maintenance end time must be in the future.');
  }
  if (!maintenanceKeys.some((item) => item.key === 'siteMaintenance.autoClosedAt')) {
    prepared.push({ key: 'siteMaintenance.autoClosedAt', value: '', description: 'Timestamp when the last window auto-closed', group: 'system', updatedBy: userId });
  }
  return prepared;
}

async function publicSettings() {
  await syncExpired();
  const map = await readMap();
  const result = {};
  PUBLIC_KEYS.forEach((key) => {
    if (map[key] !== undefined) result[key] = map[key];
  });
  result.maintenance = maintenanceState(map);
  return result;
}

module.exports = {
  PUBLIC_KEYS,
  DEFAULTS,
  ensureDefaults,
  syncExpired,
  prepareSettings,
  publicSettings,
  maintenanceState,
};
