'use strict';

const crypto = require('crypto');
const User = require('../models/User');
const Property = require('../models/Property');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');
const { notifyUser } = require('../utils/notify');
const { deleteUser } = require('../services/userDeletion');
const audit = require('../utils/audit');

/** GET /api/users */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = { isSystem: { $ne: true } };
  if (req.query.role) filter.role = req.query.role;
  if (req.query.approval) filter.approvalStatus = req.query.approval;
  if (req.query.status === 'blocked') filter.isBlocked = true;
  if (req.query.status === 'active') { filter.isBlocked = false; filter.isActive = true; }
  if (req.query.verified === 'true') filter.isEmailVerified = true;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const [data, total, counts] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
    User.aggregate([{ $match: { isSystem: { $ne: true } } }, { $group: { _id: '$role', count: { $sum: 1 } } }]),
  ]);
  res.json({ success: true, data: data.map((u) => u.toSafeJSON()), meta: { ...paginationMeta(total, page, limit), counts } });
});

/** GET /api/users/:id */
const getOne = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.isSystem) throw ApiError.notFound('User not found');
  const propertyCount = await Property.countDocuments({ $or: [{ owner: user._id }, { agent: user._id }] });
  res.json({ success: true, data: { user: user.toSafeJSON(), propertyCount } });
});

/** PATCH /api/users/:id */
const update = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.isSystem) throw ApiError.notFound('User not found');
  const allowed = ['name', 'phone', 'role', 'approvalStatus', 'isActive', 'isBlocked', 'commissionRate', 'company', 'licenseNumber', 'staffSkills', 'bio'];
  if (req.body.role && req.body.role !== user.role) {
    if (user.role === 'superadmin') {
      const admins = await User.countDocuments({ role: 'superadmin', isActive: true });
      if (admins <= 1) throw ApiError.badRequest('Cannot change the role of the only super admin');
    }
    if (req.body.role === 'superadmin' && req.user.role !== 'superadmin') throw ApiError.forbidden('Only a super admin can grant admin access');
  }
  if (String(user._id) === String(req.user._id) && (req.body.isBlocked || req.body.isActive === false)) {
    throw ApiError.badRequest('You cannot block or deactivate your own account');
  }
  allowed.forEach((k) => { if (req.body[k] !== undefined) user[k] = req.body[k]; });
  if (req.body.approvalStatus === 'approved' && !user.approvedAt) {
    user.approvedAt = new Date();
    user.approvedBy = req.user._id;
  }
  await user.save();
  await audit(req, { action: 'admin.user_updated', entity: 'User', entityId: user._id, description: `${user.email} updated` });
  res.json({ success: true, message: 'User updated', data: user.toSafeJSON() });
});

/** PATCH /api/users/:id/approve */
const approve = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.isSystem) throw ApiError.notFound('User not found');
  if (!['owner', 'agent'].includes(user.role)) throw ApiError.badRequest('Only owner and agent accounts require approval');
  user.approvalStatus = 'approved';
  user.approvedBy = req.user._id;
  user.approvedAt = new Date();
  user.approvalNote = req.body.note || '';
  await user.save();
  await notifyUser(user._id, {
    type: 'approval',
    title: 'Your professional account is approved 🎉',
    message: 'You can now publish listings and manage leads on PropertyHub.',
    link: '/dashboard',
  });
  await audit(req, { action: 'admin.user_approved', entity: 'User', entityId: user._id, description: user.email });
  res.json({ success: true, message: `${user.name} approved`, data: user.toSafeJSON() });
});

/** PATCH /api/users/:id/reject */
const reject = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.isSystem) throw ApiError.notFound('User not found');
  if (!['owner', 'agent'].includes(user.role)) throw ApiError.badRequest('Only owner and agent accounts require approval');
  user.approvalStatus = 'rejected';
  user.approvalNote = req.body.reason || 'Verification requirements not met';
  await user.save();
  await notifyUser(user._id, {
    type: 'approval',
    title: 'Account verification update',
    message: user.approvalNote,
    link: '/dashboard/profile',
  });
  await audit(req, { action: 'admin.user_rejected', entity: 'User', entityId: user._id, description: user.approvalNote });
  res.json({ success: true, message: 'Account rejected and applicant notified', data: user.toSafeJSON() });
});

/** PATCH /api/users/:id/block */
const block = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.isSystem) throw ApiError.notFound('User not found');
  if (String(user._id) === String(req.user._id)) throw ApiError.badRequest('You cannot block yourself');
  if (user.role === 'superadmin') throw ApiError.forbidden('Super admin accounts cannot be blocked');
  user.isBlocked = Boolean(req.body.blocked);
  await user.save();
  await audit(req, { action: user.isBlocked ? 'admin.user_blocked' : 'admin.user_unblocked', entity: 'User', entityId: user._id, description: user.email });
  res.json({ success: true, message: user.isBlocked ? 'User blocked' : 'User unblocked', data: user.toSafeJSON() });
});

/** DELETE /api/users/:id — permanent deletion with business history preserved. */
const remove = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.isSystem) throw ApiError.notFound('User not found');
  if (String(user._id) === String(req.user._id)) throw ApiError.badRequest('You cannot delete your own account');
  if (user.role === 'superadmin') throw ApiError.forbidden('Super admin accounts cannot be deleted');
  const email = user.email;
  const result = await deleteUser(user._id);
  await audit(req, { action: 'admin.user_deleted', entity: 'User', entityId: user._id, description: email });
  res.json({ success: true, message: 'User deleted permanently', data: result });
});

/** POST /api/users/staff */
const createStaff = asyncHandler(async (req, res) => {
  const { name, email, phone, password, staffSkills } = req.body;
  if (!name || !email) throw ApiError.badRequest('Name and email are required');
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) throw ApiError.conflict('An account with this email already exists');
  const tempPassword = password || `Staff@${crypto.randomBytes(4).toString('hex')}`;
  if (tempPassword.length < 8) throw ApiError.badRequest('Password must be at least 8 characters');
  const user = await User.create({
    name,
    email,
    phone,
    password: tempPassword,
    role: 'staff',
    isEmailVerified: true,
    approvalStatus: 'not_required',
    staffSkills: staffSkills || [],
  });
  await audit(req, { action: 'admin.staff_created', entity: 'User', entityId: user._id, description: user.email });
  res.status(201).json({
    success: true,
    message: 'Maintenance staff account created',
    data: { user: user.toSafeJSON(), tempPassword: password ? undefined : tempPassword },
  });
});

/** GET /api/users/directory/agents */
const agents = asyncHandler(async (req, res) => {
  const data = await User.find({ role: 'agent', approvalStatus: 'approved', isSystem: { $ne: true }, isActive: true, isBlocked: false }).select('name email phone avatar company commissionRate');
  res.json({ success: true, data });
});

/** GET /api/users/directory/customers – buyer picker for purchase plans */
const customers = asyncHandler(async (req, res) => {
  const data = await User.find({ role: 'customer', isSystem: { $ne: true }, isActive: true, isBlocked: false }).select('name email phone avatar');
  res.json({ success: true, data });
});

/** GET /api/users/directory/owners */
const owners = asyncHandler(async (req, res) => {
  const data = await User.find({ role: 'owner', approvalStatus: 'approved', isSystem: { $ne: true }, isActive: true, isBlocked: false }).select('name email phone avatar company');
  res.json({ success: true, data });
});

/** GET /api/users/directory/staff */
const staff = asyncHandler(async (req, res) => {
  const data = await User.find({ role: 'staff', isSystem: { $ne: true }, isActive: true, isBlocked: false }).select('name email phone avatar staffSkills');
  res.json({ success: true, data });
});

const MESSAGE_DIRECTORY_FIELDS = 'name phone role avatar company';

/**
 * GET /api/users/directory/all
 * Super admins can message any active member, whatever their role.
 */
const allForMessages = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 100 });
  const filter = { isSystem: { $ne: true }, isActive: true, isBlocked: false, _id: { $ne: req.user._id } };
  if (req.query.role) filter.role = req.query.role;
  const [data, total] = await Promise.all([
    User.find(filter).select(MESSAGE_DIRECTORY_FIELDS).sort({ role: 1, name: 1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/**
 * GET /api/users/directory/search?phone=9876543210
 * Every member can find another member by mobile number and start a saved chat.
 * At least four digits are required so this cannot be used to dump the directory.
 */
const searchByPhone = asyncHandler(async (req, res) => {
  const raw = String(req.query.phone || req.query.q || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4 || digits.length > 15) {
    throw ApiError.badRequest('Enter at least 4 digits of the mobile number');
  }
  const phonePattern = digits.split('').join('\\D*');
  const data = await User.find({
    phone: { $regex: phonePattern, $options: 'i' },
    isSystem: { $ne: true },
    isActive: true,
    isBlocked: false,
    _id: { $ne: req.user._id },
  })
    .select(MESSAGE_DIRECTORY_FIELDS)
    .sort({ name: 1 })
    .limit(20);
  res.json({ success: true, data, meta: { count: data.length, queryDigits: digits.length } });
});

module.exports = {
  list, getOne, update, approve, reject, block, remove, createStaff,
  agents, customers, owners, staff, allForMessages, searchByPhone,
};
