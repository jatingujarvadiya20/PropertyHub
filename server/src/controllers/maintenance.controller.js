'use strict';

const MaintenanceRequest = require('../models/MaintenanceRequest');
const Property = require('../models/Property');
const Rental = require('../models/Rental');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');
const { ticketId } = require('../utils/ids');
const { notifyUser, notifyMany } = require('../utils/notify');
const audit = require('../utils/audit');

const POPULATE = [
  { path: 'property', select: 'title slug propertyId address images owner agent' },
  { path: 'tenant', select: 'name email phone avatar' },
  { path: 'owner', select: 'name email phone avatar' },
  { path: 'assignedTo', select: 'name email phone avatar staffSkills' },
];

function canAccess(request, user) {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  return [request.tenant, request.owner, request.assignedTo].some((id) => id && String(id._id || id) === String(user._id));
}

/** POST /api/maintenance */
const create = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.body.property);
  if (!property) throw ApiError.notFound('Property not found');
  if (!['customer', 'owner', 'superadmin'].includes(req.user.role)) throw ApiError.forbidden('Not permitted');

  let rental = null;
  if (req.user.role === 'customer') {
    rental = await Rental.findOne({ tenant: req.user._id, property: property._id, status: { $in: ['active', 'ending'] } });
    if (!rental) throw ApiError.badRequest('You can only raise requests for your active rental');
  }
  if (req.user.role === 'owner' && String(property.owner) !== String(req.user._id)) throw ApiError.forbidden('Not your property');

  const request = await MaintenanceRequest.create({
    ticketId: ticketId(),
    property: property._id,
    rental: rental?._id,
    tenant: req.user.role === 'owner' || req.user.role === 'superadmin' ? (rental?.tenant || req.user._id) : req.user._id,
    owner: property.owner,
    title: req.body.title,
    description: req.body.description,
    category: req.body.category,
    priority: req.body.priority,
    images: req.body.images || [],
    deadline: req.body.deadline,
    history: [{ status: 'pending', note: 'Request submitted', by: req.user._id }],
  });

  await notifyUser(property.owner, {
    type: 'maintenance',
    title: `New ${request.priority} maintenance request`,
    message: `${request.title} – ${property.title}`,
    link: '/dashboard/maintenance',
  });
  if (property.agent) {
    await notifyUser(property.agent, { type: 'maintenance', title: 'Maintenance request raised', message: request.title, link: '/dashboard/maintenance' });
  }
  await audit(req, { action: 'maintenance.created', entity: 'MaintenanceRequest', entityId: request._id, description: request.ticketId });
  res.status(201).json({ success: true, message: 'Maintenance request submitted', data: request });
});

/** GET /api/maintenance */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.user.role === 'superadmin') { /* all */ }
  else if (req.user.role === 'staff') filter.assignedTo = req.user._id;
  else if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'agent') {
    const props = await Property.find({ agent: req.user._id }).select('_id');
    filter.property = { $in: props.map((p) => p._id) };
  } else filter.tenant = req.user._id;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.q) filter.$or = [{ title: new RegExp(escapeRegex(req.query.q), 'i') }, { ticketId: new RegExp(escapeRegex(req.query.q), 'i') }];

  const [data, total] = await Promise.all([
    MaintenanceRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POPULATE),
    MaintenanceRequest.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** GET /api/maintenance/:id */
const getOne = asyncHandler(async (req, res) => {
  const request = await MaintenanceRequest.findById(req.params.id).populate(POPULATE);
  if (!request) throw ApiError.notFound('Request not found');
  if (!canAccess(request, req.user)) throw ApiError.forbidden('No access to this request');
  res.json({ success: true, data: request });
});

/** PATCH /api/maintenance/:id/assign */
const assign = asyncHandler(async (req, res) => {
  const request = await MaintenanceRequest.findById(req.params.id);
  if (!request) throw ApiError.notFound('Request not found');
  if (req.user.role !== 'superadmin' && String(request.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can assign work');
  const staff = await User.findById(req.body.staffId);
  if (!staff || staff.role !== 'staff') throw ApiError.badRequest('Select a valid maintenance staff member');
  if (staff.isBlocked || !staff.isActive) throw ApiError.badRequest('This staff member is unavailable');

  request.assignedTo = staff._id;
  request.assignedAt = new Date();
  request.status = 'assigned';
  if (req.body.deadline) request.deadline = req.body.deadline;
  request.history.push({ status: 'assigned', note: `Assigned to ${staff.name}`, by: req.user._id });
  await request.save();

  await notifyUser(staff._id, {
    type: 'maintenance',
    title: 'New work order assigned',
    message: `${request.title} (${request.priority} priority)`,
    link: '/dashboard/maintenance',
  });
  await notifyUser(request.tenant, {
    type: 'maintenance',
    title: 'Maintenance assigned',
    message: `${staff.name} will handle: ${request.title}`,
    link: '/dashboard/maintenance',
  });
  await audit(req, { action: 'maintenance.assigned', entity: 'MaintenanceRequest', entityId: request._id, description: staff.name });
  res.json({ success: true, message: 'Work assigned', data: await request.populate(POPULATE) });
});

/** PATCH /api/maintenance/:id/status */
const updateStatus = asyncHandler(async (req, res) => {
  const { status, note, resolutionNotes, completionImages, cost } = req.body;
  const allowed = ['assigned', 'in_progress', 'completed', 'rejected', 'cancelled'];
  if (!allowed.includes(status)) throw ApiError.badRequest('Invalid status');
  const request = await MaintenanceRequest.findById(req.params.id);
  if (!request) throw ApiError.notFound('Request not found');
  const isStaff = String(request.assignedTo) === String(req.user._id);
  const isOwner = String(request.owner) === String(req.user._id);
  if (!isStaff && !isOwner && req.user.role !== 'superadmin') throw ApiError.forbidden('Not permitted');
  if (req.user.role === 'staff' && !isStaff) throw ApiError.forbidden('This work order is not assigned to you');

  request.status = status;
  if (status === 'in_progress') request.startedAt = request.startedAt || new Date();
  if (status === 'completed') {
    request.completedAt = new Date();
    request.resolutionNotes = resolutionNotes || note;
    request.completionImages = completionImages || request.completionImages;
    if (cost !== undefined) request.cost = Number(cost) || 0;
    request.ownerApproval = 'pending';
  }
  request.history.push({ status, note: note || resolutionNotes || `Marked ${status}`, by: req.user._id });
  await request.save();

  if (status === 'completed') {
    await notifyUser(request.owner, {
      type: 'maintenance',
      title: 'Work completed – approval needed',
      message: `${request.title} was completed by ${req.user.name}. Review and approve the work.`,
      link: '/dashboard/maintenance',
    });
    await notifyUser(request.tenant, {
      type: 'maintenance',
      title: 'Maintenance completed',
      message: `${request.title} has been marked complete.`,
      link: '/dashboard/maintenance',
    });
  } else if (['in_progress', 'rejected'].includes(status)) {
    await notifyMany([request.owner, request.tenant], {
      type: 'maintenance',
      title: `Work ${status.replace('_', ' ')}`,
      message: `${request.title}: ${note || ''}`,
      link: '/dashboard/maintenance',
    });
  }
  await audit(req, { action: `maintenance.${status}`, entity: 'MaintenanceRequest', entityId: request._id, description: request.ticketId });
  res.json({ success: true, message: `Request marked ${status.replace('_', ' ')}`, data: await request.populate(POPULATE) });
});

/** PATCH /api/maintenance/:id/approve */
const approveWork = asyncHandler(async (req, res) => {
  const request = await MaintenanceRequest.findById(req.params.id);
  if (!request) throw ApiError.notFound('Request not found');
  if (req.user.role !== 'superadmin' && String(request.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can approve work');
  if (request.status !== 'completed') throw ApiError.badRequest('Only completed work can be approved');
  request.ownerApproval = req.body.approved ? 'approved' : 'rejected';
  request.ownerApprovalNote = req.body.note;
  request.ownerApprovedAt = new Date();
  if (!req.body.approved) {
    request.status = 'in_progress';
    request.completedAt = undefined;
    request.history.push({ status: 'in_progress', note: `Owner requested rework: ${req.body.note || ''}`, by: req.user._id });
  } else {
    request.history.push({ status: 'completed', note: 'Owner approved completed work', by: req.user._id });
  }
  await request.save();
  if (request.assignedTo) {
    await notifyUser(request.assignedTo, {
      type: 'maintenance',
      title: req.body.approved ? 'Work approved' : 'Rework requested',
      message: req.body.note || request.title,
      link: '/dashboard/maintenance',
    });
  }
  res.json({ success: true, message: req.body.approved ? 'Work approved' : 'Rework requested', data: request });
});

/** POST /api/maintenance/:id/feedback */
const feedback = asyncHandler(async (req, res) => {
  const request = await MaintenanceRequest.findById(req.params.id);
  if (!request) throw ApiError.notFound('Request not found');
  if (String(request.tenant) !== String(req.user._id)) throw ApiError.forbidden('Only the customer who raised this request can rate it');
  if (request.status !== 'completed') throw ApiError.badRequest('You can rate completed work only');
  request.rating = req.body.rating;
  request.feedback = req.body.feedback;
  await request.save();
  res.json({ success: true, message: 'Thank you for your feedback', data: request });
});

/** GET /api/maintenance/staff – staff directory for owners */
const staffList = asyncHandler(async (req, res) => {
  const staff = await User.find({ role: 'staff', isActive: true, isBlocked: false }).select('name email phone avatar staffSkills approvalStatus');
  res.json({ success: true, data: staff });
});

module.exports = { create, list, getOne, assign, updateStatus, approveWork, feedback, staffList };
