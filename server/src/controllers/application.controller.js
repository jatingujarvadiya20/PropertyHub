'use strict';

const RentalApplication = require('../models/RentalApplication');
const Property = require('../models/Property');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');
const { applicationNumber } = require('../utils/ids');
const { createAgreementForApplication } = require('../services/lease');
const { notifyUser } = require('../utils/notify');
const audit = require('../utils/audit');

const POPULATE = [
  { path: 'property', select: 'title slug propertyId images address rent deposit type bedrooms bathrooms availability status' },
  { path: 'applicant', select: 'name email phone avatar isEmailVerified' },
  { path: 'owner', select: 'name email phone avatar' },
  { path: 'agent', select: 'name email avatar' },
];

/** POST /api/applications */
const create = asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer') throw ApiError.forbidden('Only customers can apply for rentals');
  const property = await Property.findById(req.body.property);
  if (!property) throw ApiError.notFound('Property not found');
  if (property.status !== 'approved') throw ApiError.badRequest('This property is not accepting applications');
  if (property.availability !== 'available') throw ApiError.badRequest('This property is not currently available');
  if (!['rent', 'commercial'].includes(property.category)) throw ApiError.badRequest('Rental applications are only for rental properties');
  if (String(property.owner) === String(req.user._id)) throw ApiError.badRequest('You cannot apply to your own property');

  const existing = await RentalApplication.findOne({
    property: property._id,
    applicant: req.user._id,
    status: { $in: ['submitted', 'under_review', 'approved'] },
  });
  if (existing) throw ApiError.conflict('You already have an active application for this property');

  const application = await RentalApplication.create({
    applicationNumber: applicationNumber(),
    property: property._id,
    applicant: req.user._id,
    owner: property.owner,
    agent: property.agent,
    message: req.body.message,
    moveInDate: req.body.moveInDate,
    leaseTermMonths: req.body.leaseTermMonths || 11,
    occupants: req.body.occupants || 1,
    employment: req.body.employment,
  });

  await notifyUser(property.owner, {
    type: 'application',
    title: 'New rental application',
    message: `${req.user.name} applied for ${property.title}.`,
    link: '/dashboard/applications',
  });
  if (property.agent) {
    await notifyUser(property.agent, {
      type: 'application',
      title: 'New rental application',
      message: `${req.user.name} applied for ${property.title}.`,
      link: '/dashboard/applications',
    });
  }
  await audit(req, { action: 'application.created', entity: 'RentalApplication', entityId: application._id, description: application.applicationNumber });
  res.status(201).json({ success: true, message: 'Application submitted. The owner will review it shortly.', data: application });
});

/** GET /api/applications */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.user.role === 'superadmin') { /* all */ }
  else if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'agent') filter.agent = req.user._id;
  else filter.applicant = req.user._id;
  if (req.query.status) filter.status = req.query.status;

  const [data, total] = await Promise.all([
    RentalApplication.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POPULATE),
    RentalApplication.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** GET /api/applications/:id */
const getOne = asyncHandler(async (req, res) => {
  const application = await RentalApplication.findById(req.params.id).populate(POPULATE).populate('agreement');
  if (!application) throw ApiError.notFound('Application not found');
  const allowed = req.user.role === 'superadmin' || [application.applicant, application.owner, application.agent].some((u) => u && String(u._id) === String(req.user._id));
  if (!allowed) throw ApiError.forbidden('No access to this application');
  res.json({ success: true, data: application });
});

/** PATCH /api/applications/:id/review */
const review = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!['under_review', 'approved', 'rejected'].includes(status)) throw ApiError.badRequest('Invalid review status');
  const application = await RentalApplication.findById(req.params.id).populate('property applicant owner');
  if (!application) throw ApiError.notFound('Application not found');
  const allowed = req.user.role === 'superadmin' || String(application.owner._id) === String(req.user._id) || String(application.agent) === String(req.user._id);
  if (!allowed) throw ApiError.forbidden('Only the owner or assigned agent can review applications');
  if (['withdrawn'].includes(application.status)) throw ApiError.badRequest('Application was withdrawn');

  application.status = status;
  application.reviewNote = note;
  application.reviewedBy = req.user._id;
  application.reviewedAt = new Date();

  if (status === 'approved') {
    const property = await Property.findById(application.property._id);
    if (property.availability !== 'available') throw ApiError.badRequest('Property is no longer available');
    const agreement = await createAgreementForApplication(application, req.user._id);
    await audit(req, { action: 'application.approved', entity: 'RentalApplication', entityId: application._id, description: application.applicationNumber });
    return res.json({ success: true, message: 'Application approved. Rental agreement created for signatures.', data: { application, agreement } });
  }

  await application.save();
  await notifyUser(application.applicant._id, {
    type: 'application',
    title: status === 'rejected' ? 'Application not approved' : 'Application under review',
    message: note || `Your application for ${application.property.title} is now ${status.replace('_', ' ')}.`,
    link: '/dashboard/applications',
  });
  await audit(req, { action: `application.${status}`, entity: 'RentalApplication', entityId: application._id, description: application.applicationNumber });
  res.json({ success: true, message: `Application marked ${status.replace('_', ' ')}`, data: application });
});

/** POST /api/applications/:id/withdraw */
const withdraw = asyncHandler(async (req, res) => {
  const application = await RentalApplication.findById(req.params.id);
  if (!application) throw ApiError.notFound('Application not found');
  if (String(application.applicant) !== String(req.user._id)) throw ApiError.forbidden('Not your application');
  if (['approved', 'withdrawn'].includes(application.status)) throw ApiError.badRequest(`Application is already ${application.status}`);
  application.status = 'withdrawn';
  await application.save();
  res.json({ success: true, message: 'Application withdrawn', data: application });
});

module.exports = { create, list, getOne, review, withdraw };
