'use strict';

const SystemSetting = require('../models/SystemSetting');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');
const audit = require('../utils/audit');
const siteSettings = require('../services/siteSettings');

/** GET /api/admin/settings */
const getSettings = asyncHandler(async (req, res) => {
  await siteSettings.syncExpired();
  const settings = await SystemSetting.find({ key: { $ne: 'platform.feePercent' } }).sort({ group: 1, key: 1 });
  res.json({ success: true, data: settings });
});

/** PUT /api/admin/settings */
const updateSettings = asyncHandler(async (req, res) => {
  const items = Array.isArray(req.body.settings) ? req.body.settings : [];
  if (!items.length) throw ApiError.badRequest('No settings supplied');
  let prepared;
  try {
    prepared = siteSettings.prepareSettings(items, req.user._id);
  } catch (err) {
    throw ApiError.badRequest(err.message);
  }
  if (!prepared.length) throw ApiError.badRequest('No valid settings supplied');
  const updated = [];
  for (const item of prepared) {
    const doc = await SystemSetting.findOneAndUpdate(
      { key: item.key },
      { $set: { value: item.value, description: item.description, group: item.group || 'general', updatedBy: item.updatedBy } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    updated.push(doc);
  }
  const maintenanceChanged = prepared.some((item) => item.key.startsWith('siteMaintenance.'));
  await audit(req, {
    action: maintenanceChanged ? 'admin.site_maintenance_updated' : 'admin.settings_updated',
    entity: 'SystemSetting',
    description: maintenanceChanged ? 'Site maintenance window updated by super admin' : `${updated.length} setting(s) updated`,
  });
  res.json({ success: true, message: 'Settings saved', data: updated });
});

/** GET /api/admin/payment-settings – super-admin gateway status; secrets are never returned. */
const paymentSettings = asyncHandler(async (req, res) => {
  const razorpay = require('../services/razorpay').gatewaySettings();
  res.json({
    success: true,
    data: {
      ...razorpay,
      fees: { platform: 0, subscription: 0, listing: 0, commission: 0, hidden: 0 },
      instructions: 'Razorpay keys and the webhook secret are server environment variables. Never place them in client code.',
    },
  });
});

/** GET /api/admin/audit-logs */
const auditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 30 });
  const filter = {};
  if (req.query.action) filter.action = new RegExp(escapeRegex(req.query.action), 'i');
  if (req.query.entity) filter.entity = req.query.entity;
  if (req.query.actor) filter.actor = req.query.actor;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.createdAt.$lte = new Date(new Date(req.query.to).setHours(23, 59, 59, 999));
  }
  const [data, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('actor', 'name email role'),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** GET /api/admin/settings/public */
const publicSettings = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: await siteSettings.publicSettings() });
});

module.exports = { getSettings, updateSettings, auditLogs, publicSettings, paymentSettings };
