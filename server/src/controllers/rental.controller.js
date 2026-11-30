'use strict';

const Rental = require('../models/Rental');
const Property = require('../models/Property');
const User = require('../models/User');
const Payment = require('../models/Payment');
const RentalAgreement = require('../models/RentalAgreement');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');
const { applyOverdueStatus, buildRentSchedule } = require('../utils/rent');
const { notifyUser, emitStatsUpdated } = require('../utils/notify');
const cancellationService = require('../services/cancellation');
const audit = require('../utils/audit');

const POPULATE = [
  { path: 'property', select: 'title slug propertyId images address type area bedrooms bathrooms owner agent' },
  { path: 'owner', select: 'name email phone avatar' },
  { path: 'tenant', select: 'name email phone avatar' },
  { path: 'agent', select: 'name email phone avatar' },
];

function canView(rental, user) {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  return [rental.owner, rental.tenant, rental.agent].some((id) => id && String(id._id || id) === String(user._id));
}

/** GET /api/rentals */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.user.role === 'superadmin') {
    /* all */
  } else if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'agent') filter.agent = req.user._id;
  else filter.tenant = req.user._id;
  if (req.query.status) filter.status = req.query.status;

  const [rentals, total] = await Promise.all([
    Rental.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POPULATE),
    Rental.countDocuments(filter),
  ]);

  let changed = false;
  for (const r of rentals) if (applyOverdueStatus(r)) changed = true;
  if (changed) await Promise.all(rentals.filter((r) => r.isModified()).map((r) => r.save()));

  res.json({ success: true, data: rentals, meta: paginationMeta(total, page, limit) });
});

/** GET /api/rentals/my – active lease for the signed-in customer */
const myRental = asyncHandler(async (req, res) => {
  const rental = await Rental.findOne({ tenant: req.user._id, status: { $in: ['active', 'ending'] } })
    .sort({ createdAt: -1 })
    .populate(POPULATE)
    .populate('agreement');
  if (!rental) return res.json({ success: true, data: null, message: 'No active lease found' });
  if (applyOverdueStatus(rental)) await rental.save();
  const payments = await Payment.find({ rental: rental._id }).sort({ createdAt: -1 }).limit(12);
  const maintenance = await MaintenanceRequest.find({ rental: rental._id }).sort({ createdAt: -1 }).limit(5);
  const nextDue = rental.paymentSchedule
    .filter((i) => ['pending', 'overdue', 'partial'].includes(i.status))
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0];
  res.json({ success: true, data: { rental, payments, maintenance, nextDue } });
});

/** GET /api/rentals/:id */
const getOne = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id).populate(POPULATE).populate('agreement');
  if (!rental) throw ApiError.notFound('Rental not found');
  if (!canView(rental, req.user)) throw ApiError.forbidden('You do not have access to this rental');
  if (applyOverdueStatus(rental)) await rental.save();
  const [payments, maintenance] = await Promise.all([
    Payment.find({ rental: rental._id }).sort({ createdAt: -1 }).populate('user', 'name email'),
    MaintenanceRequest.find({ rental: rental._id }).sort({ createdAt: -1 }).populate('assignedTo', 'name'),
  ]);
  res.json({ success: true, data: { rental, payments, maintenance } });
});

/** POST /api/rentals – direct lease creation by owner/admin */
const create = asyncHandler(async (req, res) => {
  const { property: propertyId, tenant: tenantId, startDate, endDate, rentAmount, depositAmount, dueDay } = req.body;
  const property = await Property.findById(propertyId);
  if (!property) throw ApiError.notFound('Property not found');
  if (req.user.role !== 'superadmin' && String(property.owner) !== String(req.user._id)) throw ApiError.forbidden('Not your property');
  const tenant = await User.findById(tenantId);
  if (!tenant || tenant.isSystem) throw ApiError.badRequest('Customer not found');
  if (tenant.role !== 'customer') throw ApiError.badRequest('Selected user is not a customer');
  if (!tenant.isActive || tenant.isBlocked) throw ApiError.badRequest('Selected customer is not active');
  if (new Date(endDate) <= new Date(startDate)) throw ApiError.badRequest('End date must be after start date');
  const existing = await Rental.exists({ property: property._id, status: { $in: ['active', 'ending'] } });
  if (existing) throw ApiError.conflict('This property already has an active lease');

  const rental = await Rental.create({
    rentalCode: require('../utils/ids').rentalCode(),
    property: property._id,
    owner: property.owner,
    tenant: tenant._id,
    agent: property.agent,
    rentAmount: rentAmount || property.rent,
    depositAmount: depositAmount ?? property.deposit,
    startDate,
    endDate,
    dueDay: dueDay || 5,
    status: 'active',
    paymentSchedule: buildRentSchedule({ startDate, endDate, monthlyRent: rentAmount || property.rent, dueDay: dueDay || 5 }),
    deposit: { status: 'pending', heldAmount: 0 },
  });
  property.availability = 'occupied';
  property.history.push({ action: 'leased', note: `Direct lease ${rental.rentalCode}`, by: req.user._id });
  await property.save();
  await notifyUser(tenant._id, {
    type: 'agreement',
    title: 'New lease created',
    message: `A lease for ${property.title} has been created on your account.`,
    link: `/dashboard/rentals/${rental._id}`,
  });
  await audit(req, { action: 'rental.created', entity: 'Rental', entityId: rental._id, description: rental.rentalCode });
  emitStatsUpdated('lease');
  res.status(201).json({ success: true, message: 'Lease created', data: rental });
});

/** PATCH /api/rentals/:id */
const update = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id);
  if (!rental) throw ApiError.notFound('Rental not found');
  if (req.user.role !== 'superadmin' && String(rental.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can edit lease terms');
  const allowed = ['dueDay', 'lateFeeConfig', 'notes', 'maintenanceCharge'];
  allowed.forEach((k) => { if (req.body[k] !== undefined) rental[k] = req.body[k]; });
  await rental.save();
  res.json({ success: true, message: 'Lease terms updated', data: rental });
});

/** POST /api/rentals/:id/terminate */
const terminate = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id);
  if (!rental) throw ApiError.notFound('Rental not found');
  if (req.user.role !== 'superadmin' && String(rental.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can terminate a lease');
  if (['terminated', 'ended'].includes(rental.status)) throw ApiError.badRequest('Lease is already closed');
  const reason = req.body.reason || 'Terminated by owner';
  rental.status = 'terminated';
  rental.terminatedAt = new Date();
  rental.terminationReason = reason;
  // Pending and overdue rent remains payable after termination. Do not waive
  // schedule items here, otherwise a deposit could be released against erased dues.
  await rental.save();
  await Property.findByIdAndUpdate(rental.property, { availability: 'available', $push: { history: { action: 'lease_terminated', note: reason, by: req.user._id } } });
  if (rental.agreement) await RentalAgreement.findByIdAndUpdate(rental.agreement, { status: 'terminated', terminatedAt: new Date(), terminationReason: reason });
  await notifyUser(rental.tenant, {
    type: 'agreement',
    title: 'Lease terminated',
    message: `Your lease for this property was terminated. Reason: ${reason}`,
    link: '/dashboard/rentals',
  });
  await audit(req, { action: 'rental.terminated', entity: 'Rental', entityId: rental._id, description: reason });
  emitStatsUpdated('lease');
  res.json({ success: true, message: 'Lease terminated', data: rental });
});

function assertCustomerTenant(rental, user) {
  if (String(rental.tenant) !== String(user._id)) throw ApiError.forbidden('Only the customer named on this lease can cancel it');
}

/** GET /api/rentals/:id/cancellation-quote – customer-only settlement preview. */
const cancellationQuote = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id).populate('agreement');
  if (!rental) throw ApiError.notFound('Rental not found');
  assertCustomerTenant(rental, req.user);

  const closed = ['terminated', 'ended'].includes(rental.status);
  if (closed && !rental.cancellation?.depositPending) throw ApiError.badRequest('This lease is already closed');

  const quote = await cancellationService.getCancellationQuote(rental, rental.agreement, new Date(), { ignoreEligibility: closed });
  res.json({ success: true, data: quote });
});

/** POST /api/rentals/:id/cancel – customer cancels after the monthly due date and notice period. */
const cancelByCustomer = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id).populate('agreement').populate('property', 'title');
  if (!rental) throw ApiError.notFound('Rental not found');
  assertCustomerTenant(rental, req.user);
  if (['terminated', 'ended'].includes(rental.status)) throw ApiError.badRequest('This lease is already closed');

  const reason = String(req.body.reason || '').trim();
  if (reason.length < 10) throw ApiError.badRequest('Give a cancellation reason of at least 10 characters');

  const quote = await cancellationService.getCancellationQuote(rental, rental.agreement);
  if (!quote.eligible) throw ApiError.badRequest(quote.reason);

  // Refund only when every rent due is cleared. Otherwise the deposit stays
  // held and can be released later through /release-deposit once dues are paid.
  let refunded = 0;
  if (quote.refundAmount > 0) {
    refunded = await cancellationService.refundDeposit(
      rental,
      quote.refundAmount,
      `Security deposit refund after customer cancelled ${rental.rentalCode}`,
      req
    );
  }

  const alreadyRefunded = Number(rental.deposit?.refundedAmount || 0);
  rental.deposit.refundedAmount = alreadyRefunded + refunded;
  if (refunded > 0) {
    rental.deposit.refundedAt = new Date();
    rental.deposit.status = rental.deposit.refundedAmount >= Number(rental.deposit.heldAmount || 0) ? 'refunded' : 'partially_refunded';
    rental.deposit.notes = 'Refunded after the customer cleared all dues and cancelled the lease.';
  } else if (quote.availableDeposit > 0) {
    rental.deposit.notes = 'Deposit retained because rent dues were outstanding at cancellation. It will be released after the dues are cleared.';
  }

  rental.status = 'terminated';
  rental.terminatedAt = new Date();
  rental.terminationReason = reason;
  rental.cancellation = {
    requestedAt: new Date(),
    finalizedAt: new Date(),
    noticeUntil: quote.earliestDate,
    reason,
    by: req.user._id,
    duesAtCancellation: quote.outstanding,
    refundAmount: refunded,
    depositPending: quote.outstanding > 0 && quote.availableDeposit > 0,
  };
  await rental.save();

  const agreementId = rental.agreement?._id || rental.agreement;
  await Property.findByIdAndUpdate(rental.property, {
    availability: 'available',
    $push: { history: { action: 'lease_cancelled_by_customer', note: reason, by: req.user._id } },
  });
  if (agreementId) {
    await RentalAgreement.findByIdAndUpdate(agreementId, { status: 'terminated', terminatedAt: new Date(), terminationReason: reason });
  }

  await notifyUser(req.user._id, {
    type: 'agreement',
    title: 'Rental cancelled',
    message: refunded > 0
      ? `Your lease for ${rental.property?.title || 'this property'} is cancelled and ₹${refunded.toLocaleString('en-IN')} of your deposit has been refunded.`
      : `Your lease for ${rental.property?.title || 'this property'} is cancelled. Your deposit will be released after the pending dues are cleared.`,
    link: `/dashboard/rentals/${rental._id}`,
  });
  await notifyUser(rental.owner, {
    type: 'agreement',
    title: 'Customer cancelled a lease',
    message: `${req.user.name} cancelled the lease for ${rental.property?.title || 'your property'}. Reason: ${reason}`,
    link: `/dashboard/rentals/${rental._id}`,
  });
  await audit(req, {
    action: 'rental.cancelled_by_customer',
    entity: 'Rental',
    entityId: rental._id,
    description: `${reason} | dues:${quote.outstanding} refund:${refunded}`,
  });
  emitStatsUpdated('lease');

  res.json({
    success: true,
    message: refunded > 0
      ? 'Lease cancelled and security deposit refunded'
      : 'Lease cancelled. The deposit will be released after pending dues are cleared.',
    data: { rental, quote: { ...quote, refundedAmount: refunded } },
  });
});

/** POST /api/rentals/:id/release-deposit – release the held deposit after late settlement. */
const releaseDepositAfterCancellation = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id).populate('property', 'title');
  if (!rental) throw ApiError.notFound('Rental not found');
  assertCustomerTenant(rental, req.user);
  if (!rental.cancellation?.depositPending) throw ApiError.badRequest('No deposit is pending release for this cancellation');

  const quote = await cancellationService.getCancellationQuote(rental, rental.agreement, new Date(), { ignoreEligibility: true });
  if (quote.outstanding > 0) {
    throw ApiError.badRequest(`Clear ₹${quote.outstanding.toLocaleString('en-IN')} of pending rent before the deposit can be released`);
  }

  const refunded = await cancellationService.refundDeposit(
    rental,
    quote.availableDeposit,
    `Security deposit released after ${rental.rentalCode} dues were cleared`,
    req
  );

  rental.deposit.refundedAmount = Number(rental.deposit.refundedAmount || 0) + refunded;
  rental.deposit.refundedAt = new Date();
  rental.deposit.status = rental.deposit.refundedAmount >= Number(rental.deposit.heldAmount || 0) ? 'refunded' : 'partially_refunded';
  rental.deposit.notes = 'Released after the customer cleared all pending dues following cancellation.';
  rental.cancellation.depositPending = false;
  rental.cancellation.refundAmount = Number(rental.cancellation.refundAmount || 0) + refunded;
  await rental.save();

  await notifyUser(req.user._id, {
    type: 'payment',
    title: 'Security deposit refunded',
    message: `₹${refunded.toLocaleString('en-IN')} of your deposit has been refunded after all dues were cleared.`,
    link: '/dashboard/payments',
  });
  await notifyUser(rental.owner, {
    type: 'payment',
    title: 'Deposit released after cancellation',
    message: `₹${refunded.toLocaleString('en-IN')} of ${req.user.name}'s deposit was refunded after dues were cleared.`,
    link: '/dashboard/payments',
  });
  await audit(req, { action: 'rental.deposit_released_after_cancel', entity: 'Rental', entityId: rental._id, description: `₹${refunded}` });

  res.json({ success: true, message: 'Security deposit refunded', data: { rental, refundedAmount: refunded } });
});

/** POST /api/rentals/:id/renew */
const renew = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id);
  if (!rental) throw ApiError.notFound('Rental not found');
  if (req.user.role !== 'superadmin' && String(rental.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can renew');
  if (!['active', 'ending'].includes(rental.status)) throw ApiError.badRequest('Only active leases can be renewed');
  const newEndDate = req.body.endDate ? new Date(req.body.endDate) : new Date(new Date(rental.endDate).setMonth(new Date(rental.endDate).getMonth() + 11));
  if (newEndDate <= new Date(rental.endDate)) throw ApiError.badRequest('New end date must be after the current end date');
  const newRent = Number(req.body.rentAmount) > 0 ? Number(req.body.rentAmount) : rental.rentAmount;

  const extensionStart = new Date(new Date(rental.endDate).getTime() + 86400000);
  const extra = buildRentSchedule({ startDate: extensionStart, endDate: newEndDate, monthlyRent: newRent, dueDay: rental.dueDay });
  const existingPeriods = new Set(rental.paymentSchedule.map((i) => `${i.period}-${new Date(i.dueDate).getTime()}`));
  extra.forEach((i) => {
    if (!existingPeriods.has(`${i.period}-${new Date(i.dueDate).getTime()}`)) rental.paymentSchedule.push(i);
  });

  rental.renewalHistory.push({ previousEndDate: rental.endDate, newEndDate, newRent, by: req.user._id });
  rental.endDate = newEndDate;
  rental.rentAmount = newRent;
  rental.status = 'active';
  await rental.save();

  if (rental.agreement) {
    await RentalAgreement.findByIdAndUpdate(rental.agreement, { endDate: newEndDate, monthlyRent: newRent, status: 'active' });
  }
  await notifyUser(rental.tenant, {
    type: 'agreement',
    title: 'Lease renewed',
    message: `Your lease has been renewed until ${newEndDate.toDateString()} at ₹${newRent.toLocaleString('en-IN')}/month.`,
    link: `/dashboard/rentals/${rental._id}`,
  });
  await audit(req, { action: 'rental.renewed', entity: 'Rental', entityId: rental._id, description: `Until ${newEndDate.toDateString()}` });
  emitStatsUpdated('lease');
  res.json({ success: true, message: 'Lease renewed', data: rental });
});

/** POST /api/rentals/:id/refund-deposit */
const refundDeposit = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id).populate('property', 'title');
  if (!rental) throw ApiError.notFound('Rental not found');
  if (req.user.role !== 'superadmin' && String(rental.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can refund a deposit');
  if (applyOverdueStatus(rental)) await rental.save();
  if (Number(rental.outstanding) > 0) throw ApiError.badRequest(`Clear ₹${Number(rental.outstanding).toLocaleString('en-IN')} of rent dues before refunding the deposit`);
  if (!['held', 'partially_refunded'].includes(rental.deposit.status)) throw ApiError.badRequest('No held deposit available for refund');

  const amount = Number(req.body.amount);
  const already = Number(rental.deposit.refundedAmount || 0);
  const available = Number(rental.deposit.heldAmount || 0) - already;
  if (!Number.isFinite(amount) || amount <= 0) throw ApiError.badRequest('Enter a refund amount greater than 0');
  if (amount > available) throw ApiError.badRequest(`Refund cannot exceed ₹${available.toLocaleString('en-IN')}`);

  const deductions = Array.isArray(req.body.deductions) ? req.body.deductions : [];
  const reason = String(req.body.notes || '').trim() || `Security deposit refund for ${rental.rentalCode}`;
  const refunded = await cancellationService.refundDeposit(rental, amount, reason, req);

  rental.deposit.refundedAmount = already + refunded;
  rental.deposit.refundedAt = new Date();
  rental.deposit.deductions = deductions;
  rental.deposit.notes = reason;
  rental.deposit.status = rental.deposit.refundedAmount >= Number(rental.deposit.heldAmount || 0) ? 'refunded' : 'partially_refunded';
  await rental.save();

  await notifyUser(rental.tenant, {
    type: 'payment',
    title: 'Security deposit refunded',
    message: `₹${refunded.toLocaleString('en-IN')} of your deposit has been refunded.`,
    link: '/dashboard/payments',
  });
  await audit(req, { action: 'rental.deposit_refunded', entity: 'Rental', entityId: rental._id, description: `₹${refunded}` });
  res.json({ success: true, message: 'Deposit refund recorded', data: rental });
});

/** GET /api/rentals/:id/schedule */
const schedule = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id);
  if (!rental) throw ApiError.notFound('Rental not found');
  if (!canView(rental, req.user)) throw ApiError.forbidden('No access');
  if (applyOverdueStatus(rental)) await rental.save();
  res.json({ success: true, data: rental.paymentSchedule, summary: { outstanding: rental.outstanding, isOverdue: rental.isOverdue } });
});

/** GET /api/rentals/:id/receipts */
const receipts = asyncHandler(async (req, res) => {
  const rental = await Rental.findById(req.params.id);
  if (!rental) throw ApiError.notFound('Rental not found');
  if (!canView(rental, req.user)) throw ApiError.forbidden('No access');
  const payments = await Payment.find({ rental: rental._id, status: { $in: ['paid', 'refunded', 'partially_refunded'] } }).sort({ paidAt: -1 });
  res.json({ success: true, data: payments });
});

module.exports = {
  list, myRental, getOne, create, update, terminate,
  cancellationQuote, cancelByCustomer, releaseDepositAfterCancellation,
  renew, refundDeposit, schedule, receipts,
};
