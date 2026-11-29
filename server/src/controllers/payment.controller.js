'use strict';

const Payment = require('../models/Payment');
const Rental = require('../models/Rental');
const Property = require('../models/Property');
const User = require('../models/User');
const Purchase = require('../models/Purchase');
const Payout = require('../models/Payout');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');
const { receiptNumber, purchaseCode, payoutCode, transactionCode } = require('../utils/ids');
const razorpayService = require('../services/razorpay');
const { settlePayment, refundPaymentRecord, emitPaymentUpdate } = require('../services/payment');
const { generateReceiptPDF, generateInvoicePDF } = require('../services/pdf');
const { notifyUser } = require('../utils/notify');
const env = require('../config/env');
const audit = require('../utils/audit');
const logger = require('../utils/logger');

const round500 = (n) => Math.max(500, Math.round(n / 500) * 500);
const INR = (value) => Number(value || 0).toLocaleString('en-IN');
// Accept +91, 91 or plain 10-digit Indian numbers; compare only the subscriber number.
const normalizePhone = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
};

/** GET /api/payments/config */
const config = asyncHandler(async (req, res) => {
  res.json({ success: true, data: razorpayService.publicConfig() });
});

async function findReusableOrder({ req, idempotencyKey }) {
  if (!idempotencyKey) return null;
  const existing = await Payment.findOne({ idempotencyKey, user: req.user._id });
  if (!existing) return null;
  if (existing.status === 'failed') {
    throw ApiError.conflict('This payment attempt failed. Start a new payment to retry.');
  }
  return existing;
}

function assertPayerRole(role, type) {
  if (role === 'superadmin' || type === 'other') return;
  if (['owner', 'customer'].includes(role) && type === 'maintenance') return;
  if (role === 'customer' && ['rent', 'security_deposit', 'late_fee', 'service_charge', 'booking', 'purchase_installment'].includes(type)) return;
  throw ApiError.forbidden('This role cannot initiate this payment type. Customers pay rent, purchases and maintenance; owners may raise maintenance payments.');
}

/**
 * Resolve the lease/purchase/property context and the amount from records.
 * Checkout lets a superadmin pay on behalf of someone; admin-created links must
 * be tied to the selected PropertyHub member, hence `enforceOwnership`.
 */
async function resolvePaymentContext({
  type, rentalId, scheduleItemId, propertyId, purchaseId, installmentId,
  recipientId, requestedAmount, payer, enforceOwnership = false,
  allowRequestedAmountOverride = false,
}) {
  let rental = null;
  let property = null;
  let purchase = null;
  let scheduleItem = null;
  let amount = 0;
  let recipient = null;
  let recipientRole = '';
  const isPayer = (id) => String(id || '') === String(payer._id);

  if (['rent', 'security_deposit', 'late_fee', 'service_charge'].includes(type)) {
    if (!rentalId) throw ApiError.badRequest('Rental is required for this payment type');
    rental = await Rental.findById(rentalId).populate('property');
    if (!rental) throw ApiError.notFound('Rental not found');
    if (enforceOwnership && !isPayer(rental.tenant)) {
      throw ApiError.forbidden('Only the customer named on this lease can pay it');
    }
    property = rental.property;
    recipient = await User.findById(rental.owner).select('name role');
    recipientRole = 'owner';
    if (type === 'rent') {
      if (!scheduleItemId) throw ApiError.badRequest('Select the rent period to pay');
      scheduleItem = rental.paymentSchedule.id(scheduleItemId);
      if (!scheduleItem) throw ApiError.notFound('Rent schedule item not found');
      if (scheduleItem.status === 'paid') throw ApiError.conflict('This rent period is already paid');
      amount = Math.max(1, scheduleItem.amount + (scheduleItem.lateFee || 0) - (scheduleItem.paidAmount || 0));
    } else if (type === 'security_deposit') {
      const remaining = (rental.depositAmount || 0) - (rental.deposit?.heldAmount || 0);
      if (remaining <= 0) throw ApiError.conflict('Security deposit is already fully paid');
      amount = remaining;
    } else if (type === 'late_fee') {
      const totalLate = (rental.paymentSchedule || []).reduce((s, i) => s + (i.status !== 'paid' ? i.lateFee || 0 : 0), 0);
      if (totalLate <= 0) throw ApiError.badRequest('No late fees are due');
      amount = totalLate;
    } else {
      amount = rental.maintenanceCharge || property?.maintenanceCharge || 0;
      if (!amount) throw ApiError.badRequest('No service charge is configured for this rental');
    }
  } else if (type === 'booking' && purchaseId) {
    purchase = await Purchase.findById(purchaseId).populate('property');
    if (!purchase) throw ApiError.notFound('Purchase not found');
    if (enforceOwnership && !isPayer(purchase.buyer)) throw ApiError.forbidden('Not your purchase');
    if (purchase.status === 'cancelled' || purchase.status === 'completed') throw ApiError.conflict('This purchase is no longer open');
    if (purchase.bookingPaidAmount > 0) throw ApiError.conflict('Booking amount is already paid');
    property = purchase.property;
    recipient = await User.findById(purchase.owner).select('name role');
    recipientRole = 'owner';
    amount = purchase.bookingAmount || property?.serviceCharge || round500((property?.price || 5000) * 0.01);
  } else if (type === 'purchase_installment') {
    if (!purchaseId || !installmentId) throw ApiError.badRequest('Purchase and installment are required');
    purchase = await Purchase.findById(purchaseId).populate('property');
    if (!purchase) throw ApiError.notFound('Purchase not found');
    if (enforceOwnership && !isPayer(purchase.buyer)) throw ApiError.forbidden('Not your purchase');
    const item = purchase.installments.id(installmentId);
    if (!item) throw ApiError.notFound('Installment not found');
    if (item.status === 'paid' || item.paidAmount >= item.amount) throw ApiError.conflict('This installment is already paid');
    property = purchase.property;
    recipient = await User.findById(purchase.owner).select('name role');
    recipientRole = 'owner';
    amount = Math.max(1, item.amount - (item.paidAmount || 0));
  } else if (type === 'booking') {
    if (!propertyId) throw ApiError.badRequest('Property is required for a booking payment');
    property = await Property.findById(propertyId);
    if (!property) throw ApiError.notFound('Property not found');
    if (property.status !== 'approved') throw ApiError.badRequest('Property is not available');
    recipient = await User.findById(property.owner).select('name role');
    recipientRole = 'owner';
    amount = allowRequestedAmountOverride && requestedAmount >= 1
      ? requestedAmount
      : property.serviceCharge || round500((property.rent || property.price || 5000) * 0.01);
  } else if (type === 'maintenance') {
    if (!recipientId) throw ApiError.badRequest('Select the staff member or service provider to pay');
    recipient = await User.findById(recipientId).select('name role');
    if (!recipient || !['staff', 'owner'].includes(recipient.role)) throw ApiError.badRequest('Recipient must be a staff member or owner');
    recipientRole = recipient.role;
    if (propertyId) property = await Property.findById(propertyId);
    if (!requestedAmount || requestedAmount < 1) throw ApiError.badRequest('Amount is required');
    amount = requestedAmount;
  } else if (type === 'other') {
    if (propertyId) {
      property = await Property.findById(propertyId);
      if (!property) throw ApiError.notFound('Property not found');
      recipient = await User.findById(property.owner).select('name role');
      recipientRole = 'owner';
    }
    if (!requestedAmount || requestedAmount < 1) throw ApiError.badRequest('Amount is required');
    amount = requestedAmount;
  } else {
    throw ApiError.badRequest('Unsupported payment type');
  }

  return { rental, property, purchase, scheduleItem, amount, recipient, recipientRole };
}

/** POST /api/payments/order – real Razorpay order only. */
const createOrder = asyncHandler(async (req, res) => {
  const {
    type, rentalId, scheduleItemId, propertyId, purchaseId, installmentId,
    amount: requestedAmount, description, idempotencyKey, recipientId,
  } = req.body;
  assertPayerRole(req.user.role, type);

  const reused = await findReusableOrder({ req, idempotencyKey });
  if (reused) {
    return res.status(200).json({
      success: true,
      message: reused.status === 'paid' ? 'Payment already completed' : 'Existing payment order reused',
      data: {
        payment: reused,
        order: { id: reused.razorpay?.orderId || reused.receiptNumber, amount: Math.round(reused.amount * 100), currency: reused.currency },
        keyId: razorpayService.isLive ? env.razorpay.keyId : null,
        mode: 'razorpay',
        prefill: { name: req.user.name, email: req.user.email, contact: req.user.phone || '' },
        notice: razorpayService.publicConfig().notice,
      },
    });
  }

  const { rental, property, purchase, scheduleItem, amount, recipient, recipientRole } = await resolvePaymentContext({
    type, rentalId, scheduleItemId, propertyId, purchaseId, installmentId,
    recipientId, requestedAmount, payer: req.user,
    enforceOwnership: req.user.role !== 'superadmin',
  });

  const payment = await Payment.create({
    receiptNumber: receiptNumber(),
    idempotencyKey: idempotencyKey || undefined,
    user: req.user._id,
    payer: req.user._id,
    payerName: req.user.name,
    recipient: recipient?._id,
    recipientName: recipient?.name || 'Service provider',
    recipientRole,
    rental: rental?._id,
    property: property?._id,
    purchase: purchase?._id,
    installmentId: installmentId || undefined,
    agreement: rental?.agreement,
    type,
    amount,
    currency: env.razorpay.currency,
    status: 'created',
    method: 'razorpay',
    gateway: 'razorpay',
    scheduleItemId: scheduleItem?._id,
    schedulePeriod: scheduleItem?.period,
    dueDate: scheduleItem?.dueDate,
    description: description || `${type.replace(/_/g, ' ')} payment${property ? ` – ${property.title}` : ''}`,
    createdBy: req.user._id,
    metadata: {
      lateFee: scheduleItem?.lateFee || 0,
      recipient: recipient?._id,
      recipientRole,
      purchaseId: purchase?._id,
      installmentId,
      propertyId: property?._id,
    },
  });

  let order;
  try {
    order = await razorpayService.createOrder({
      amount,
      receipt: payment.receiptNumber,
      notes: { paymentId: String(payment._id), type, userId: String(req.user._id), recipientId: String(recipient?._id || '') },
    });
  } catch (err) {
    payment.status = 'failed';
    await payment.save();
    logger.error('Payment order creation failed', err.message);
    throw err;
  }

  payment.razorpay = { orderId: order.id };
  await payment.save();

  res.status(201).json({
    success: true,
    message: 'Payment order created',
    data: {
      payment,
      order: { id: order.id, amount: order.amount, currency: order.currency },
      keyId: env.razorpay.keyId,
      mode: 'razorpay',
      prefill: { name: req.user.name, email: req.user.email, contact: req.user.phone || '' },
      notice: razorpayService.publicConfig().notice,
    },
  });
});

/** POST /api/payments/payment-link – superadmin sends a real Razorpay link to a member. */
const sendPaymentLink = asyncHandler(async (req, res) => {
  const {
    phone, userId, type, rentalId, scheduleItemId, propertyId, purchaseId,
    installmentId, recipientId, amount: requestedAmount, description,
    expiresInDays, idempotencyKey,
  } = req.body;

  const target = await User.findOne({ _id: userId, isActive: true, isBlocked: false });
  if (!target) throw ApiError.notFound('PropertyHub user not found');

  const enteredDigits = normalizePhone(phone);
  const userDigits = normalizePhone(target.phone);
  if (!userDigits || enteredDigits.length !== 10 || enteredDigits !== userDigits) {
    throw ApiError.badRequest('Mobile number does not match the selected PropertyHub user');
  }

  assertPayerRole(target.role, type);

  if (idempotencyKey) {
    const existing = await Payment.findOne({ idempotencyKey, createdBy: req.user._id });
    if (existing) {
      if (existing.status === 'failed') throw ApiError.conflict('This payment link attempt failed. Start a new one to retry.');
      return res.status(200).json({
        success: true,
        message: existing.status === 'paid' ? 'Payment already completed' : 'Payment link already sent',
        data: { payment: existing, link: existing.razorpay, recipient: { _id: target._id, name: target.name, phone: target.phone, role: target.role } },
      });
    }
  }

  const { rental, property, purchase, scheduleItem, amount, recipient, recipientRole } = await resolvePaymentContext({
    type, rentalId, scheduleItemId, propertyId, purchaseId, installmentId,
    recipientId, requestedAmount, payer: target,
    enforceOwnership: true,
    allowRequestedAmountOverride: true,
  });

  const expiryDays = Number(expiresInDays || 7);
  const expireBy = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);
  const key = idempotencyKey || `link_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const purpose = String(description || '').trim() ||
    `${type.replace(/_/g, ' ')} payment${property ? ` – ${property.title}` : ''}`;

  const payment = await Payment.create({
    receiptNumber: receiptNumber(),
    idempotencyKey: key,
    user: target._id,
    payer: target._id,
    payerName: target.name,
    recipient: recipient?._id,
    recipientName: recipient?.name || 'Service provider',
    recipientRole,
    rental: rental?._id,
    property: property?._id,
    purchase: purchase?._id,
    installmentId: installmentId || undefined,
    agreement: rental?.agreement,
    type,
    amount,
    currency: env.razorpay.currency,
    status: 'created',
    method: 'razorpay',
    gateway: 'razorpay',
    scheduleItemId: scheduleItem?._id,
    schedulePeriod: scheduleItem?.period,
    description: purpose,
    createdBy: req.user._id,
    metadata: {
      lateFee: scheduleItem?.lateFee || 0,
      recipient: recipient?._id,
      recipientRole,
      purchaseId: purchase?._id,
      installmentId,
      propertyId: property?._id,
      paymentLink: true,
      sentBy: req.user._id,
      sentTo: target._id,
      expiresAt: expireBy,
    },
  });

  let link;
  try {
    link = await razorpayService.createPaymentLink({
      amount,
      description: purpose,
      referenceId: payment.receiptNumber,
      customer: { name: target.name, email: target.email, phone: target.phone },
      expireBy,
      notes: {
        paymentId: String(payment._id),
        receiptNumber: payment.receiptNumber,
        type,
        payerId: String(target._id),
        recipientId: String(recipient?._id || ''),
        sentBy: String(req.user._id),
      },
    });
  } catch (err) {
    payment.status = 'failed';
    await payment.save();
    await audit(req, {
      action: 'payment.link_failed', entity: 'Payment', entityId: payment._id,
      description: `Could not send ${type} payment link to ${target.name}`, status: 'failure',
    });
    throw err;
  }

  payment.razorpay = {
    orderId: link.orderId,
    linkId: link.id,
    linkUrl: link.url,
    linkStatus: link.status,
    expiresAt: link.expiresAt,
  };
  await payment.save();
  emitPaymentUpdate(payment);

  await notifyUser(target._id, {
    type: 'payment',
    title: 'Payment link ready',
    message: `A ₹${INR(amount)} ${type.replace(/_/g, ' ')} payment link is ready and was sent by SMS/email. It expires ${expireBy.toISOString()}.`,
    link: link.url,
    meta: { paymentId: payment._id, linkId: link.id },
  });
  await audit(req, {
    action: 'payment.link_sent',
    entity: 'Payment',
    entityId: payment._id,
    description: `${type} link for ₹${INR(amount)} sent to ${target.name} (${target.role})`,
    meta: { linkId: link.id, expiresAt: expireBy, recipientId: target._id },
  });
  logger.info(`Payment link sent ${payment.receiptNumber} to ${target.email || target.phone}`);

  res.status(201).json({
    success: true,
    message: 'Payment link sent to the PropertyHub user by Razorpay',
    data: {
      payment,
      link: {
        id: link.id,
        url: link.url,
        status: link.status,
        orderId: link.orderId,
        expiresAt: link.expiresAt,
      },
      recipient: { _id: target._id, name: target.name, phone: target.phone, email: target.email, role: target.role },
    },
  });
});

/** POST /api/payments/verify */
const verify = asyncHandler(async (req, res) => {
  const { paymentId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const payment = await Payment.findById(paymentId);
  if (!payment) throw ApiError.notFound('Payment not found');
  if (String(payment.user) !== String(req.user._id) && req.user.role !== 'superadmin') throw ApiError.forbidden('Not your payment');
  if (payment.status === 'paid') return res.json({ success: true, message: 'Payment already verified', data: payment });
  if (payment.gateway !== 'razorpay') throw ApiError.badRequest('Only gateway payments can be verified here');
  if (payment.status === 'failed') throw ApiError.conflict('This payment order failed. Start a new payment.');
  if (payment.razorpay?.orderId !== razorpay_order_id) throw ApiError.badRequest('Order mismatch for this payment');

  const result = razorpayService.verifySignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
  if (!result.valid) {
    payment.status = 'failed';
    await payment.save();
    await audit(req, { action: 'payment.verify_failed', entity: 'Payment', entityId: payment._id, description: 'Invalid signature', status: 'failure' });
    throw ApiError.badRequest('Payment signature verification failed. No payment was recorded.');
  }

  let remote;
  try {
    remote = await razorpayService.fetchPayment(razorpay_payment_id);
  } catch (err) {
    throw ApiError.serviceUnavailable('Payment signature is valid but the gateway could not be reached. Do not retry until the order status is confirmed.');
  }
  const captured = remote?.status === 'captured' &&
    Number(remote.amount) >= Math.round(payment.amount * 100) &&
    String(remote.order_id || '') === String(razorpay_order_id);
  if (!captured) {
    throw ApiError.badRequest('The gateway has not confirmed a captured payment for the full amount. No payment was recorded.');
  }

  const settled = await settlePayment(payment, {
    req,
    method: 'razorpay',
    razorpay: { orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature },
  });
  res.json({ success: true, message: 'Payment verified and recorded in full', data: settled.payment });
});

/** POST /api/payments/manual – owner records an offline payment. */
const manual = asyncHandler(async (req, res) => {
  const { rentalId, scheduleItemId, type, amount, method, notes, paidAt } = req.body;
  const rental = await Rental.findById(rentalId).populate('property');
  if (!rental) throw ApiError.notFound('Rental not found');
  if (req.user.role !== 'superadmin' && String(rental.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can record payments');
  const scheduleItem = scheduleItemId ? rental.paymentSchedule.id(scheduleItemId) : null;
  if (type === 'rent' && !scheduleItem) throw ApiError.badRequest('Select a rent period');
  if (scheduleItem?.status === 'paid') throw ApiError.conflict('This period is already paid');

  const owner = await User.findById(rental.owner).select('name role');
  const customer = await User.findById(rental.tenant).select('name role');
  const payment = await Payment.create({
    receiptNumber: receiptNumber(),
    user: rental.tenant,
    payer: rental.tenant,
    payerName: customer?.name || '',
    recipient: rental.owner,
    recipientName: owner?.name || '',
    recipientRole: 'owner',
    rental: rental._id,
    property: rental.property?._id,
    agreement: rental.agreement,
    type,
    amount,
    currency: env.razorpay.currency,
    status: 'paid',
    method,
    gateway: 'manual',
    platformFee: 0,
    scheduleItemId: scheduleItem?._id,
    schedulePeriod: scheduleItem?.period,
    dueDate: scheduleItem?.dueDate,
    paidAt: paidAt || new Date(),
    verifiedAt: new Date(),
    description: notes || `${type.replace('_', ' ')} recorded manually`,
    createdBy: req.user._id,
    notes,
    metadata: { recordedBy: req.user.name },
  });

  if (scheduleItem) {
    const totalDue = scheduleItem.amount + (scheduleItem.lateFee || 0);
    scheduleItem.status = amount >= totalDue ? 'paid' : 'partial';
    scheduleItem.paidAmount = amount;
    scheduleItem.paidAt = payment.paidAt;
    scheduleItem.payment = payment._id;
    await rental.save();
  }
  if (type === 'security_deposit') {
    rental.deposit.status = 'held';
    rental.deposit.heldAmount = (rental.deposit.heldAmount || 0) + amount;
    await rental.save();
  }

  await Transaction.create({
    transactionCode: transactionCode(),
    payment: payment._id,
    user: rental.owner,
    payer: rental.tenant,
    recipient: rental.owner,
    recipientRole: 'owner',
    property: rental.property?._id,
    rental: rental._id,
    type: type === 'security_deposit' ? 'deposit_credit' : 'rent_credit',
    direction: 'credit',
    amount,
    description: `${method} payment recorded by owner – ${payment.receiptNumber}`,
    metadata: { gateway: 'manual', method, platformFee: 0 },
  });

  await notifyUser(rental.tenant, {
    type: 'payment',
    title: 'Payment recorded',
    message: `Your ${method.replace('_', ' ')} payment of ₹${INR(amount)} was recorded. Receipt ${payment.receiptNumber}. No fees were deducted.`,
    link: '/dashboard/payments',
  });
  emitPaymentUpdate(payment);
  await audit(req, { action: 'payment.manual_recorded', entity: 'Payment', entityId: payment._id, description: `${method} ₹${amount}` });
  res.status(201).json({ success: true, message: 'Offline payment recorded', data: payment });
});

/** GET /api/payments */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.user.role === 'superadmin') {
    /* all payments */
  } else if (req.user.role === 'owner') {
    filter.$or = [
      { user: req.user._id },
      { recipient: req.user._id },
      { 'metadata.recipient': req.user._id },
    ];
    const properties = await Property.find({ owner: req.user._id }).select('_id');
    filter.$or.push({ property: { $in: properties.map((p) => p._id) } });
  } else if (req.user.role === 'agent') {
    // Agents never receive rent or sale proceeds. Only payments where they are
    // explicitly named as payer/recipient are visible; brokerage lives in Payout.
    filter.$or = [{ user: req.user._id }, { recipient: req.user._id }, { 'metadata.recipient': req.user._id }];
  } else if (req.user.role === 'staff') {
    filter.$or = [{ recipient: req.user._id }, { 'metadata.recipient': req.user._id }];
  } else {
    filter.user = req.user._id;
  }
  if (req.query.status) filter.status = req.query.status;
  if (req.query.type) filter.type = req.query.type;
  if (req.query.q) filter.receiptNumber = new RegExp(escapeRegex(req.query.q), 'i');
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.createdAt.$lte = new Date(new Date(req.query.to).setHours(23, 59, 59, 999));
  }

  const [data, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)
      .populate('user payer recipient', 'name email role')
      .populate('property', 'title propertyId images')
      .populate('rental', 'rentalCode'),
    Payment.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

async function loadPaymentForOwner(req) {
  const payment = await Payment.findById(req.params.id)
    .populate('rental property user payer recipient');
  if (!payment) throw ApiError.notFound('Payment not found');
  const role = req.user.role;
  const id = String(req.user._id);
  const isPayer = [payment.user, payment.payer].some((u) => u && String(u._id || u) === id);
  const isRecipient = payment.recipient && String(payment.recipient._id || payment.recipient) === id;
  const isOwner = payment.rental && payment.rental.owner && String(payment.rental.owner) === id;
  const propertyOwner = payment.property && payment.property.owner && String(payment.property.owner) === id;
  if (!isPayer && !isRecipient && !isOwner && !propertyOwner && role !== 'superadmin') {
    throw ApiError.forbidden('No access to this payment');
  }
  return payment;
}

const getOne = asyncHandler(async (req, res) => {
  const payment = await loadPaymentForOwner(req);
  res.json({ success: true, data: payment });
});

const refund = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate('rental property');
  if (!payment) throw ApiError.notFound('Payment not found');
  if (req.user.role !== 'superadmin' && (!payment.recipient || String(payment.recipient) !== String(req.user._id)) &&
      (!payment.rental || String(payment.rental.owner) !== String(req.user._id))) {
    throw ApiError.forbidden('Only the recipient, owner or an admin can refund this payment');
  }
  if (!['paid', 'partially_refunded'].includes(payment.status)) throw ApiError.badRequest('Payment is not refundable');
  const amount = Number(req.body.amount) || payment.amount;
  const available = payment.amount - (payment.refund?.amount || 0);
  if (amount > available) throw ApiError.badRequest(`Only ₹${INR(available)} is available to refund`);

  let gatewayRef;
  if (payment.gateway === 'razorpay' && payment.razorpay?.paymentId) {
    const result = await razorpayService.refundPayment(payment.razorpay.paymentId, amount, { reason: req.body.reason });
    gatewayRef = result.id;
  }
  const updated = await refundPaymentRecord(payment, { amount, reason: req.body.reason, req, razorpayRefundId: gatewayRef });
  res.json({ success: true, message: 'Refund processed', data: updated });
});

const receipt = asyncHandler(async (req, res) => {
  const payment = await loadPaymentForOwner(req);
  if (!['paid', 'refunded', 'partially_refunded'].includes(payment.status)) throw ApiError.badRequest('A receipt is only available for completed payments');
  const property = payment.property?.title ? payment.property : payment.rental?.property ? await Property.findById(payment.rental.property) : null;
  const pdf = await generateReceiptPDF({ payment, user: payment.user, property, rental: payment.rental });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${payment.receiptNumber}.pdf"`);
  res.send(pdf);
});

const invoice = asyncHandler(async (req, res) => {
  const payment = await loadPaymentForOwner(req);
  const property = payment.property?.title ? payment.property : payment.rental?.property ? await Property.findById(payment.rental.property) : null;
  const pdf = await generateInvoicePDF({ payment, user: payment.user, property, rental: payment.rental });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="INV-${payment.receiptNumber}.pdf"`);
  res.send(pdf);
});

/** Purchase deals: booking + installments + separately recorded brokerage. */
const listPurchases = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'superadmin') {
    /* all */
  } else if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'agent') filter.agent = req.user._id;
  else filter.buyer = req.user._id;
  const data = await Purchase.find(filter).sort({ createdAt: -1 })
    .populate('buyer owner agent', 'name email phone')
    .populate('property', 'title propertyId address city');
  res.json({ success: true, data });
});

const createPurchase = asyncHandler(async (req, res) => {
  const { buyer, propertyId, totalAmount, bookingAmount, brokerageRate, notes } = req.body;
  const property = await Property.findById(propertyId);
  if (!property) throw ApiError.notFound('Property not found');
  if (req.user.role === 'owner' && String(property.owner) !== String(req.user._id)) throw ApiError.forbidden('Not your property');
  if (req.user.role === 'agent' && String(property.agent || '') !== String(req.user._id)) throw ApiError.forbidden('Not your assigned property');
  if (!['owner', 'agent', 'superadmin'].includes(req.user.role)) throw ApiError.forbidden('Only owners, agents and admins can create a purchase deal');
  const buyerUser = await User.findById(buyer).select('name email role');
  if (!buyerUser) throw ApiError.notFound('Buyer not found');
  if (bookingAmount > totalAmount) throw ApiError.badRequest('Booking amount cannot exceed the total price');
  const agent = property.agent ? await User.findById(property.agent).select('name commissionRate') : null;
  const rate = brokerageRate ?? agent?.commissionRate ?? 0;
  const purchase = await Purchase.create({
    purchaseCode: purchaseCode(),
    buyer,
    owner: property.owner,
    agent: property.agent,
    property: property._id,
    totalAmount,
    bookingAmount,
    brokerageRate: rate,
    brokerageAmount: Math.round((totalAmount * rate) / 100),
    notes,
    createdBy: req.user._id,
  });
  await notifyUser(buyer, {
    type: 'payment',
    title: 'Purchase plan ready',
    message: `Your purchase plan ${purchase.purchaseCode} for ${property.title} is ready. Total ${INR(totalAmount)}; booking ${INR(bookingAmount)}.`,
    link: '/dashboard/payments',
  });
  await audit(req, { action: 'purchase.created', entity: 'Purchase', entityId: purchase._id, description: `${purchase.purchaseCode} ₹${totalAmount}` });
  res.status(201).json({ success: true, message: 'Purchase plan created', data: purchase });
});

const getPurchase = asyncHandler(async (req, res) => {
  const purchase = await Purchase.findById(req.params.id)
    .populate('buyer owner agent', 'name email phone')
    .populate('property', 'title propertyId address');
  if (!purchase) throw ApiError.notFound('Purchase not found');
  const id = String(req.user._id);
  if (req.user.role !== 'superadmin' && ![purchase.buyer, purchase.owner, purchase.agent].some((u) => u && String(u._id || u) === id)) {
    throw ApiError.forbidden('No access to this purchase');
  }
  res.json({ success: true, data: purchase });
});

const addInstallment = asyncHandler(async (req, res) => {
  const purchase = await Purchase.findById(req.params.id);
  if (!purchase) throw ApiError.notFound('Purchase not found');
  if (req.user.role !== 'superadmin' && String(purchase.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can set installments');
  const outstanding = purchase.remainingAmount;
  if (req.body.amount > outstanding) throw ApiError.badRequest(`Installment cannot exceed the remaining ₹${INR(outstanding)}`);
  purchase.installments.push({
    label: req.body.label || 'Installment',
    amount: req.body.amount,
    dueDate: req.body.dueDate,
  });
  purchase.status = 'installments';
  await purchase.save();
  await notifyUser(purchase.buyer, {
    type: 'payment',
    title: 'New purchase installment',
    message: `An installment of ₹${INR(req.body.amount)} is due${req.body.dueDate ? ` on ${new Date(req.body.dueDate).toLocaleDateString('en-IN')}` : ''} for ${purchase.purchaseCode}.`,
    link: '/dashboard/payments',
  });
  await audit(req, { action: 'purchase.installment_added', entity: 'Purchase', entityId: purchase._id, description: `₹${req.body.amount}` });
  res.status(201).json({ success: true, message: 'Installment added', data: purchase });
});

/** Payouts: no payout is ever marked paid without a gateway confirmation. */
const listPayouts = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'superadmin' ? {} : { recipient: req.user._id };
  const data = await Payout.find(filter).sort({ createdAt: -1 })
    .populate('recipient', 'name email role phone')
    .populate('payment', 'receiptNumber amount')
    .populate('maintenanceRequest', 'ticketId title status');
  res.json({ success: true, data });
});

const requestPayout = asyncHandler(async (req, res) => {
  const recipient = req.user.role === 'superadmin' ? req.body.recipient : req.user._id;
  if (req.user.role === 'superadmin' && !['owner', 'agent', 'staff'].includes(req.body.recipientRole)) throw ApiError.badRequest('Invalid recipient role');
  const recipientUser = await User.findById(recipient).select('name role');
  if (!recipientUser) throw ApiError.notFound('Recipient not found');
  if (!['owner', 'agent', 'staff'].includes(recipientUser.role)) throw ApiError.badRequest('Payouts are available only to owners, agents and staff');
  const payout = await Payout.create({
    payoutCode: payoutCode(),
    recipient,
    recipientRole: recipientUser.role,
    amount: req.body.amount,
    sourceType: req.body.sourceType,
    sourceId: req.body.sourceId,
    description: req.body.description,
    fundAccountId: req.body.fundAccountId,
    requestedBy: req.user._id,
  });
  await audit(req, { action: 'payout.requested', entity: 'Payout', entityId: payout._id, description: `₹${req.body.amount} to ${recipientUser.name}` });
  res.status(201).json({ success: true, message: 'Payout request submitted for approval', data: payout });
});

const approvePayout = asyncHandler(async (req, res) => {
  const payout = await Payout.findById(req.params.id);
  if (!payout) throw ApiError.notFound('Payout not found');
  if (!['pending', 'approved'].includes(payout.status)) throw ApiError.conflict('This payout has already been processed');
  const fundAccountId = req.body.fundAccountId || payout.fundAccountId;
  let result;
  try {
    result = await razorpayService.createPayout({ amount: payout.amount, fundAccountId, description: payout.description, notes: { payoutCode: payout.payoutCode } });
  } catch (err) {
    await audit(req, { action: 'payout.approval_failed', entity: 'Payout', entityId: payout._id, description: err.message, status: 'failure' });
    throw err;
  }
  payout.status = 'processing';
  payout.fundAccountId = fundAccountId;
  payout.razorpayPayoutId = result.id;
  payout.approvedBy = req.user._id;
  payout.approvedAt = new Date();
  await payout.save();
  await notifyUser(payout.recipient, {
    type: 'payout',
    title: 'Payout initiated',
    message: `₹${INR(payout.amount)} payout ${payout.payoutCode} has been initiated.`,
    link: '/dashboard/payments',
  });
  await audit(req, { action: 'payout.approved', entity: 'Payout', entityId: payout._id, description: `${payout.payoutCode} ₹${payout.amount}` });
  res.json({ success: true, message: 'Payout initiated on Razorpay', data: payout });
});

/** Disputes are tracked separately from refunds so money is never moved silently. */
const openDispute = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw ApiError.notFound('Payment not found');
  if (payment.dispute?.status && payment.dispute.status !== 'none' && payment.dispute.status !== 'resolved') throw ApiError.conflict('A dispute is already open');
  const id = String(req.user._id);
  if (req.user.role !== 'superadmin' && ![payment.user, payment.payer, payment.recipient].some((u) => u && String(u._id || u) === id)) {
    throw ApiError.forbidden('No access to this payment');
  }
  payment.dispute = { status: 'open', reason: req.body.reason, openedBy: req.user._id, openedAt: new Date() };
  await payment.save();
  await notifyUser(payment.user, { type: 'payment', title: 'Dispute opened', message: `A dispute was opened for ${payment.receiptNumber}. Super Admin will review it.`, link: '/dashboard/payments' });
  await audit(req, { action: 'payment.dispute_opened', entity: 'Payment', entityId: payment._id, description: req.body.reason });
  res.status(201).json({ success: true, message: 'Dispute submitted', data: payment.dispute });
});

const listDisputes = asyncHandler(async (req, res) => {
  const filter = { 'dispute.status': { $in: ['open', 'under_review'] } };
  if (req.user.role !== 'superadmin') filter.user = req.user._id;
  const data = await Payment.find(filter).sort({ 'dispute.openedAt': -1 }).populate('user recipient', 'name email role');
  res.json({ success: true, data });
});

const resolveDispute = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw ApiError.notFound('Payment not found');
  if (!['open', 'under_review'].includes(payment.dispute?.status)) throw ApiError.badRequest('No open dispute on this payment');
  payment.dispute.status = req.body.status;
  payment.dispute.resolution = req.body.resolution;
  payment.dispute.resolvedBy = req.user._id;
  payment.dispute.resolvedAt = new Date();
  await payment.save();
  await notifyUser(payment.user, { type: 'payment', title: 'Dispute resolved', message: `Your dispute for ${payment.receiptNumber} was resolved: ${req.body.resolution}`, link: '/dashboard/payments' });
  await audit(req, { action: 'payment.dispute_resolved', entity: 'Payment', entityId: payment._id, description: req.body.resolution });
  res.json({ success: true, message: 'Dispute resolved', data: payment.dispute });
});

/** POST /api/payments/webhook (raw body registered before express.json). */
const webhook = asyncHandler(async (req, res) => {
  if (!razorpayService.verifyWebhookSignature(req.body, req.headers['x-razorpay-signature'])) {
    logger.warn('Invalid Razorpay webhook signature');
    return res.status(400).json({ success: false, message: 'Invalid signature' });
  }
  const event = JSON.parse(req.body.toString());
  logger.info(`Razorpay webhook: ${event.event}`);

  const linkIdOf = (entity) => entity?.payment_link_id || entity?.link_id || event.payload?.payment_link?.entity?.id;

  const findWebhookPayment = async (entity) => {
    const linkId = linkIdOf(entity);
    const matches = [];
    if (entity?.order_id) matches.push({ 'razorpay.orderId': entity.order_id });
    if (linkId) matches.push({ 'razorpay.linkId': linkId });
    if (entity?.id) matches.push({ 'razorpay.paymentId': entity.id });
    for (const match of matches) {
      const found = await Payment.findOne(match);
      if (found) return found;
    }
    return null;
  };

  if (event.event === 'payment.captured') {
    const entity = event.payload?.payment?.entity;
    const payment = await findWebhookPayment(entity);
    if (payment && payment.status !== 'paid') {
      try {
        const remote = await razorpayService.fetchPayment(entity.id);
        const captured = remote?.status === 'captured' && Number(remote.amount) >= Math.round(payment.amount * 100);
        if (!captured) throw new Error('Gateway did not confirm a captured payment for the full amount');
        payment.razorpay.paymentId = entity.id;
        payment.razorpay.linkId = payment.razorpay.linkId || linkIdOf(entity) || undefined;
        await settlePayment(payment, { method: 'razorpay', razorpay: { paymentId: entity.id } });
      } catch (err) {
        logger.error('Webhook settlement failed', err.message);
        return res.status(422).json({ success: false, message: err.message });
      }
    }
  }

  if (event.event === 'payment.failed') {
    const entity = event.payload?.payment?.entity;
    const payment = await findWebhookPayment(entity);
    if (payment && ['created', 'pending'].includes(payment.status)) {
      payment.status = 'failed';
      payment.notes = entity?.error_description || entity?.error_code || 'Payment failed at the gateway';
      payment.metadata = { ...(payment.metadata || {}), gatewayFailure: payment.notes, linkId: linkIdOf(entity) || null };
      await payment.save();
      emitPaymentUpdate(payment);
      await notifyUser(payment.user, {
        type: 'payment',
        title: 'Payment could not be completed',
        message: `Your payment for ${payment.receiptNumber} failed at the gateway. You can try the link again if it is still active.`,
        link: '/dashboard/payments',
        meta: { paymentId: payment._id },
      });
    }
  }

  if (event.event === 'payout.processed' || event.event === 'payout.failed') {
    const entity = event.payload?.payout?.entity;
    const payout = await Payout.findOne({ razorpayPayoutId: entity?.id });
    if (payout && !['paid', 'failed'].includes(payout.status)) {
      if (event.event === 'payout.processed') {
        payout.status = 'paid';
        payout.paidAt = new Date();
        await payout.save();
        await Transaction.create({
          transactionCode: transactionCode(),
          user: payout.recipient,
          payer: payout.recipient,
          recipient: payout.recipient,
          recipientRole: payout.recipientRole,
          type: 'payout',
          direction: 'debit',
          amount: payout.amount,
          description: `Payout ${payout.payoutCode}`,
          reference: payout.razorpayPayoutId,
        });
        await notifyUser(payout.recipient, { type: 'payout', title: 'Payout credited', message: `₹${INR(payout.amount)} was paid out for ${payout.payoutCode}.`, link: '/dashboard/payments' });
      } else {
        payout.status = 'failed';
        payout.failureReason = entity?.failure_reason || 'Payout failed at the gateway';
        await payout.save();
        await notifyUser(payout.recipient, { type: 'payout', title: 'Payout failed', message: payout.failureReason, link: '/dashboard/payments' });
      }
      await audit(null, { action: `payout.${payout.status}`, entity: 'Payout', entityId: payout._id, description: payout.payoutCode });
    }
  }

  if (event.event === 'payment.refunded') {
    const entity = event.payload?.refund?.entity;
    const payment = await Payment.findOne({ 'razorpay.paymentId': entity?.payment_id });
    if (payment && payment.refund?.razorpayRefundId !== entity.id) {
      await refundPaymentRecord(payment, { amount: Number(entity.amount) / 100, reason: entity.reason || 'Razorpay refund', req: null, razorpayRefundId: entity.id });
    }
  }

  res.json({ received: true });
});

module.exports = {
  config, createOrder, sendPaymentLink, verify, manual, list, getOne, refund, receipt, invoice,
  listPurchases, createPurchase, getPurchase, addInstallment,
  listPayouts, requestPayout, approvePayout,
  openDispute, listDisputes, resolveDispute, webhook,
};
