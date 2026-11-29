'use strict';

const Appointment = require('../models/Appointment');
const Property = require('../models/Property');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');
const { notifyUser, notifyMany } = require('../utils/notify');
const audit = require('../utils/audit');

const POPULATE = [
  { path: 'property', select: 'title slug propertyId images address owner agent' },
  { path: 'user', select: 'name email phone avatar' },
  { path: 'agent', select: 'name email phone avatar' },
  { path: 'owner', select: 'name email phone avatar' },
];

/** POST /api/appointments */
const create = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.body.property);
  if (!property) throw ApiError.notFound('Property not found');
  if (property.status !== 'approved') throw ApiError.badRequest('This property is not open for visits');
  if (String(property.owner) === String(req.user._id)) throw ApiError.badRequest('You cannot schedule a visit to your own property');

  const clash = await Appointment.findOne({
    user: req.user._id,
    property: property._id,
    scheduledAt: req.body.scheduledAt,
    status: { $in: ['pending', 'confirmed'] },
  });
  if (clash) throw ApiError.conflict('You already requested this time slot for this property');

  const appointment = await Appointment.create({
    property: property._id,
    user: req.user._id,
    agent: property.agent,
    owner: property.owner,
    scheduledAt: req.body.scheduledAt,
    durationMinutes: req.body.durationMinutes,
    mode: req.body.mode,
    notes: req.body.notes,
  });

  await notifyMany([property.owner, property.agent].filter(Boolean), {
    type: 'appointment',
    title: 'New visit request',
    message: `${req.user.name} wants to visit ${property.title} on ${new Date(appointment.scheduledAt).toLocaleString('en-IN')}.`,
    link: '/dashboard/appointments',
  });
  await notifyUser(req.user._id, {
    type: 'appointment',
    title: 'Visit request sent',
    message: `Your visit for ${property.title} is pending confirmation.`,
    link: '/dashboard/appointments',
  });
  await audit(req, { action: 'appointment.created', entity: 'Appointment', entityId: appointment._id, description: property.title });
  res.status(201).json({ success: true, message: 'Visit requested. You will be notified once confirmed.', data: appointment });
});

/** GET /api/appointments */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 30 });
  const filter = {};
  if (req.user.role === 'superadmin') { /* all */ }
  else if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'agent') filter.agent = req.user._id;
  else filter.user = req.user._id;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.upcoming === 'true') filter.scheduledAt = { $gte: new Date() };
  const [data, total] = await Promise.all([
    Appointment.find(filter).sort({ scheduledAt: 1 }).skip(skip).limit(limit).populate(POPULATE),
    Appointment.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** PATCH /api/appointments/:id/status */
const updateStatus = asyncHandler(async (req, res) => {
  const allowed = ['confirmed', 'completed', 'cancelled', 'no_show'];
  if (!allowed.includes(req.body.status)) throw ApiError.badRequest('Invalid status');
  const appointment = await Appointment.findById(req.params.id).populate('property', 'title owner agent');
  if (!appointment) throw ApiError.notFound('Appointment not found');
  const isUser = String(appointment.user) === String(req.user._id);
  const isHost = [appointment.owner, appointment.agent].some((id) => id && String(id) === String(req.user._id));
  if (!isUser && !isHost && req.user.role !== 'superadmin') throw ApiError.forbidden('Not permitted');
  if (req.body.status === 'cancelled' && appointment.status === 'completed') throw ApiError.badRequest('Completed visits cannot be cancelled');

  appointment.status = req.body.status;
  appointment.cancelReason = req.body.reason;
  await appointment.save();

  const recipients = [appointment.user, appointment.owner, appointment.agent].filter((id) => id && String(id) !== String(req.user._id));
  await notifyMany(recipients, {
    type: 'appointment',
    title: `Visit ${req.body.status}`,
    message: `${appointment.property?.title || 'Property visit'} on ${new Date(appointment.scheduledAt).toLocaleString('en-IN')} is now ${req.body.status}.`,
    link: '/dashboard/appointments',
  });
  await audit(req, { action: `appointment.${req.body.status}`, entity: 'Appointment', entityId: appointment._id, description: appointment.property?.title });
  res.json({ success: true, message: `Visit ${req.body.status}`, data: appointment });
});

/** PATCH /api/appointments/:id/reschedule */
const reschedule = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findById(req.params.id).populate('property', 'title');
  if (!appointment) throw ApiError.notFound('Appointment not found');
  const isHost = [appointment.owner, appointment.agent].some((id) => id && String(id) === String(req.user._id));
  if (!isHost && req.user.role !== 'superadmin') throw ApiError.forbidden('Only the host can reschedule');
  if (!req.body.scheduledAt) throw ApiError.badRequest('New date and time required');
  appointment.previousScheduledAt = appointment.scheduledAt;
  appointment.scheduledAt = new Date(req.body.scheduledAt);
  appointment.status = 'pending';
  appointment.rescheduleReason = req.body.reason;
  await appointment.save();
  await notifyUser(appointment.user, {
    type: 'appointment',
    title: 'Visit rescheduled',
    message: `${appointment.property?.title || 'Property visit'} moved to ${appointment.scheduledAt.toLocaleString('en-IN')}. Please confirm.`,
    link: '/dashboard/appointments',
  });
  res.json({ success: true, message: 'Visit rescheduled and customer notified', data: appointment });
});

/** DELETE /api/appointments/:id (admin) */
const remove = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findByIdAndDelete(req.params.id);
  if (!appointment) throw ApiError.notFound('Appointment not found');
  res.json({ success: true, message: 'Appointment deleted' });
});

module.exports = { create, list, updateStatus, reschedule, remove };
