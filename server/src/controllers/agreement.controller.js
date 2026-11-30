'use strict';

const RentalAgreement = require('../models/RentalAgreement');
const Rental = require('../models/Rental');
const Property = require('../models/Property');
const User = require('../models/User');
const RentalApplication = require('../models/RentalApplication');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');
const { agreementNumber } = require('../utils/ids');
const { defaultTerms, defaultClauses, activateLease } = require('../services/lease');
const { notifyUser, emitStatsUpdated } = require('../utils/notify');
const { generateAgreementPDF } = require('../services/pdf');
const audit = require('../utils/audit');

const POPULATE = [
  { path: 'property', select: 'title slug propertyId images address type area bedrooms bathrooms owner agent' },
  { path: 'owner', select: 'name email phone avatar' },
  { path: 'tenant', select: 'name email phone avatar' },
];

function canView(agreement, user) {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  return [agreement.owner, agreement.tenant].some((id) => String(id._id || id) === String(user._id));
}

/** POST /api/agreements */
const create = asyncHandler(async (req, res) => {
  const { application: applicationId, property: propertyId, tenant: tenantId, tenantEmail, startDate, endDate, monthlyRent, securityDeposit, dueDay, noticePeriodDays, rentEscalationPercent, terms, clauses } = req.body;
  if (new Date(endDate) <= new Date(startDate)) throw ApiError.badRequest('End date must be after the start date');

  let application = null;
  let property;
  let tenant;

  if (applicationId) {
    application = await RentalApplication.findById(applicationId).populate('property applicant');
    if (!application) throw ApiError.notFound('Application not found');
    if (req.user.role !== 'superadmin' && String(application.owner) !== String(req.user._id)) throw ApiError.forbidden('Not your application');
    if (['rejected', 'withdrawn'].includes(application.status)) throw ApiError.badRequest('This application was rejected or withdrawn');
    property = await Property.findById(application.property._id);
    tenant = await User.findById(application.applicant._id);
  } else {
    if (!propertyId) throw ApiError.badRequest('Property is required');
    property = await Property.findById(propertyId);
    if (!property) throw ApiError.notFound('Property not found');
    if (req.user.role !== 'superadmin' && String(property.owner) !== String(req.user._id)) throw ApiError.forbidden('You can only create agreements for your properties');
    tenant = tenantId ? await User.findById(tenantId) : tenantEmail ? await User.findOne({ email: tenantEmail.toLowerCase() }) : null;
    if (!tenant) throw ApiError.badRequest('Select a registered customer or provide a valid customer email');
  }
  if (!property) throw ApiError.notFound('Property not found');
  if (!tenant) throw ApiError.badRequest('Customer account not found');
  if (String(tenant._id) === String(property.owner)) throw ApiError.badRequest('Owner and customer cannot be the same account');

  const existing = await RentalAgreement.findOne({
    property: property._id,
    tenant: tenant._id,
    status: { $in: ['draft', 'pending_owner', 'pending_tenant', 'active'] },
  });
  if (existing) throw ApiError.conflict('An open or active agreement already exists for this customer and property');

  const owner = await User.findById(property.owner);
  const agreement = await RentalAgreement.create({
    agreementNumber: agreementNumber(),
    property: property._id,
    owner: property.owner,
    tenant: tenant._id,
    application: application?._id,
    startDate,
    endDate,
    monthlyRent,
    securityDeposit: securityDeposit ?? 0,
    dueDay: dueDay ?? 5,
    noticePeriodDays: noticePeriodDays ?? 30,
    rentEscalationPercent: rentEscalationPercent ?? 0,
    terms: terms || defaultTerms({ owner, tenant, property, startDate, endDate, monthlyRent, securityDeposit, dueDay: dueDay ?? 5, noticePeriodDays: noticePeriodDays ?? 30 }),
    clauses: clauses?.length ? clauses : defaultClauses(),
    status: 'pending_owner',
    createdBy: req.user._id,
    sentAt: new Date(),
  });

  if (application) {
    application.agreement = agreement._id;
    if (application.status === 'submitted' || application.status === 'under_review') application.status = 'approved';
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();
  }

  await notifyUser(property.owner, {
    type: 'agreement',
    title: 'Agreement ready for signature',
    message: `Review and sign the lease for ${property.title} with ${tenant.name}.`,
    link: `/dashboard/rentals?agreement=${agreement._id}`,
  });

  await audit(req, { action: 'agreement.created', entity: 'RentalAgreement', entityId: agreement._id, description: agreement.agreementNumber });
  const populated = await agreement.populate(POPULATE);
  res.status(201).json({ success: true, message: 'Agreement created. Owner signature requested.', data: populated });
});

/** GET /api/agreements */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.user.role === 'superadmin') {
    if (req.query.status) filter.status = req.query.status;
  } else if (req.user.role === 'owner') {
    filter.owner = req.user._id;
    if (req.query.status) filter.status = req.query.status;
  } else {
    filter.tenant = req.user._id;
    if (req.query.status) filter.status = req.query.status;
  }
  const [data, total] = await Promise.all([
    RentalAgreement.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POPULATE),
    RentalAgreement.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** GET /api/agreements/:id */
const getOne = asyncHandler(async (req, res) => {
  const agreement = await RentalAgreement.findById(req.params.id).populate(POPULATE).populate('rental');
  if (!agreement) throw ApiError.notFound('Agreement not found');
  if (!canView(agreement, req.user)) throw ApiError.forbidden('You do not have access to this agreement');
  res.json({ success: true, data: agreement });
});

/** PATCH /api/agreements/:id */
const update = asyncHandler(async (req, res) => {
  const agreement = await RentalAgreement.findById(req.params.id);
  if (!agreement) throw ApiError.notFound('Agreement not found');
  if (req.user.role !== 'superadmin' && String(agreement.owner) !== String(req.user._id)) throw ApiError.forbidden('Not your agreement');
  if (agreement.signatures?.tenant?.accepted) throw ApiError.badRequest('Agreement already signed by the customer and cannot be edited');
  const allowed = ['startDate', 'endDate', 'monthlyRent', 'securityDeposit', 'dueDay', 'noticePeriodDays', 'rentEscalationPercent', 'terms', 'clauses'];
  allowed.forEach((k) => { if (req.body[k] !== undefined) agreement[k] = req.body[k]; });
  if (new Date(agreement.endDate) <= new Date(agreement.startDate)) throw ApiError.badRequest('End date must be after start date');
  agreement.version += 1;
  agreement.status = 'pending_owner';
  await agreement.save();
  res.json({ success: true, message: 'Agreement updated', data: agreement });
});

/** POST /api/agreements/:id/sign */
const sign = asyncHandler(async (req, res) => {
  const agreement = await RentalAgreement.findById(req.params.id);
  if (!agreement) throw ApiError.notFound('Agreement not found');
  if (['active', 'terminated', 'expired', 'rejected'].includes(agreement.status)) throw ApiError.badRequest(`Agreement is ${agreement.status} and cannot be signed`);
  const isOwner = String(agreement.owner) === String(req.user._id);
  const isTenant = String(agreement.tenant) === String(req.user._id);
  if (!isOwner && !isTenant) throw ApiError.forbidden('Only the owner or customer can sign this agreement');
  if (!req.body.accepted) throw ApiError.badRequest('You must accept the agreement terms');

  const signature = {
    name: req.body.name || req.user.name,
    signedAt: new Date(),
    ip: req.ip,
    userAgent: req.headers['user-agent'],
    accepted: true,
  };
  if (isOwner) agreement.signatures.owner = signature;
  else agreement.signatures.tenant = signature;

  const both = agreement.signatures.owner?.accepted && agreement.signatures.tenant?.accepted;
  if (both) {
    await agreement.save();
    const { rental } = await activateLease(agreement, req.user._id);
    const populated = await RentalAgreement.findById(agreement._id).populate(POPULATE);
    await audit(req, { action: 'agreement.signed', entity: 'RentalAgreement', entityId: agreement._id, description: `${req.user.role} signed – lease activated` });
    return res.json({ success: true, message: 'Agreement fully signed. Your lease is now active!', data: { agreement: populated, rental } });
  }

  agreement.status = isOwner ? 'pending_tenant' : 'pending_owner';
  await agreement.save();
  const other = isOwner ? agreement.tenant : agreement.owner;
  await notifyUser(other, {
    type: 'agreement',
    title: 'Signature required',
    message: `${req.user.name} signed the rental agreement. Please review and sign.`,
    link: '/dashboard/rentals',
  });
  await audit(req, { action: 'agreement.signed', entity: 'RentalAgreement', entityId: agreement._id, description: `${req.user.role} signature recorded` });
  const populated = await agreement.populate(POPULATE);
  res.json({ success: true, message: 'Signature recorded. Waiting for the other party.', data: populated });
});

/** POST /api/agreements/:id/reject */
const reject = asyncHandler(async (req, res) => {
  const agreement = await RentalAgreement.findById(req.params.id);
  if (!agreement) throw ApiError.notFound('Agreement not found');
  if (!canView(agreement, req.user)) throw ApiError.forbidden('Not your agreement');
  if (agreement.status === 'active') throw ApiError.badRequest('Active agreements must be terminated instead of rejected');
  agreement.status = 'rejected';
  agreement.rejectedBy = req.user._id;
  agreement.rejectionReason = req.body.reason || 'Rejected by party';
  await agreement.save();
  const other = String(agreement.owner) === String(req.user._id) ? agreement.tenant : agreement.owner;
  await notifyUser(other, {
    type: 'agreement',
    title: 'Agreement rejected',
    message: agreement.rejectionReason,
    link: '/dashboard/rentals',
  });
  res.json({ success: true, message: 'Agreement rejected', data: agreement });
});

/** POST /api/agreements/:id/terminate */
const terminate = asyncHandler(async (req, res) => {
  const agreement = await RentalAgreement.findById(req.params.id);
  if (!agreement) throw ApiError.notFound('Agreement not found');
  if (req.user.role !== 'superadmin' && String(agreement.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can terminate');
  if (agreement.status === 'terminated') throw ApiError.badRequest('Agreement already terminated');
  agreement.status = 'terminated';
  agreement.terminatedAt = new Date();
  agreement.terminationReason = req.body.reason || 'Terminated by owner';
  await agreement.save();

  const rental = await Rental.findOne({ agreement: agreement._id });
  if (rental) {
    rental.status = 'terminated';
    rental.terminatedAt = new Date();
    rental.terminationReason = agreement.terminationReason;
    rental.paymentSchedule.forEach((i) => { if (['pending', 'overdue'].includes(i.status)) i.status = 'waived'; });
    await rental.save();
    await Property.findByIdAndUpdate(rental.property, { availability: 'available', $push: { history: { action: 'lease_terminated', note: agreement.terminationReason, by: req.user._id } } });
    await notifyUser(rental.tenant, {
      type: 'agreement',
      title: 'Lease terminated',
      message: `Your lease was terminated. Reason: ${agreement.terminationReason}`,
      link: '/dashboard/rentals',
    });
  }
  await audit(req, { action: 'agreement.terminated', entity: 'RentalAgreement', entityId: agreement._id, description: agreement.terminationReason });
  emitStatsUpdated('lease');
  res.json({ success: true, message: 'Agreement terminated', data: agreement });
});

/** GET /api/agreements/:id/pdf */
const downloadPdf = asyncHandler(async (req, res) => {
  const agreement = await RentalAgreement.findById(req.params.id).populate(POPULATE);
  if (!agreement) throw ApiError.notFound('Agreement not found');
  if (!canView(agreement, req.user)) throw ApiError.forbidden('You do not have access to this agreement');
  const pdf = await generateAgreementPDF({
    agreement,
    property: agreement.property,
    owner: agreement.owner,
    tenant: agreement.tenant,
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${agreement.agreementNumber}.pdf"`);
  res.send(pdf);
});

module.exports = { create, list, getOne, update, sign, reject, terminate, downloadPdf };
