'use strict';

const Payment = require('../models/Payment');
const Transaction = require('../models/Transaction');
const Rental = require('../models/Rental');
const Property = require('../models/Property');
const Purchase = require('../models/Purchase');
const Payout = require('../models/Payout');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { transactionCode, payoutCode } = require('../utils/ids');
const { notifyUser, emitToUser, emitToRoom } = require('../utils/notify');
const audit = require('../utils/audit');
const logger = require('../utils/logger');

const money = (value) => Number(value || 0).toLocaleString('en-IN');
const asId = (value) => String(value?._id || value || '');

/** Push payment state to every browser that can see this payment. */
function emitPaymentUpdate(payment) {
  const payload = {
    paymentId: String(payment._id),
    receiptNumber: payment.receiptNumber,
    status: payment.status,
    type: payment.type,
    amount: payment.amount,
    gateway: payment.gateway || null,
    method: payment.method || null,
    linkId: payment.razorpay?.linkId || null,
    paidAt: payment.paidAt || null,
    refundAmount: payment.refund?.amount || 0,
  };
  const recipients = [
    payment.user, payment.payer, payment.recipient,
    payment.createdBy, payment.metadata?.sentBy, payment.metadata?.sentTo,
  ].map(asId).filter(Boolean);
  [...new Set(recipients)].forEach((id) => emitToUser(id, 'payment:updated', payload));
  emitToRoom('role:superadmin', 'payment:updated', payload);
}

async function resolveParties(payment, { rental, property, purchase }) {
  const payer = await User.findById(payment.user).select('name email role');
  let recipient = null;
  let recipientRole = '';

  if (['rent', 'security_deposit', 'late_fee', 'service_charge'].includes(payment.type) && rental) {
    recipient = await User.findById(rental.owner).select('name email role');
    recipientRole = 'owner';
  } else if (payment.type === 'maintenance') {
    const candidateId = payment.metadata?.recipient || payment.metadata?.assignedTo;
    if (candidateId) recipient = await User.findById(candidateId).select('name email role');
    if (!recipient && property?.owner) recipient = await User.findById(property.owner).select('name email role');
    recipientRole = recipient?.role || 'service_provider';
  } else if (payment.property || purchase) {
    const ownerId = purchase?.owner || property?.owner;
    if (ownerId) recipient = await User.findById(ownerId).select('name email role');
    recipientRole = recipient?.role || 'owner';
  }

  return { payer, recipient, recipientRole };
}

async function createBrokeragePayout(purchase, req) {
  if (!purchase?.agent || !purchase.brokerageAmount || purchase.brokeragePayoutCreated) return null;
  const existing = await Payout.findOne({ sourceType: 'brokerage', sourceId: purchase._id });
  if (existing) return existing;
  const payout = await Payout.create({
    payoutCode: payoutCode(),
    recipient: purchase.agent,
    recipientRole: 'agent',
    amount: purchase.brokerageAmount,
    sourceType: 'brokerage',
    sourceId: purchase._id,
    purchase: purchase._id,
    description: `Agreed brokerage for ${purchase.purchaseCode}`,
    requestedBy: req?.user?._id,
    metadata: { brokerageRate: purchase.brokerageRate, property: purchase.property },
  });
  purchase.brokeragePayoutCreated = true;
  await purchase.save();
  await notifyUser(purchase.agent, {
    type: 'payout',
    title: 'Brokerage recorded',
    message: `Brokerage of ₹${money(purchase.brokerageAmount)} for ${purchase.purchaseCode} is pending payout.`,
    link: '/dashboard/payments',
    meta: { payoutId: payout._id },
  });
  return payout;
}

/**
 * Mark a payment as paid and apply every side effect exactly once.
 * There are no platform fees, subscriptions, listing fees or deductions.
 */
async function settlePayment(payment, { req, method, razorpay } = {}) {
  if (payment.status === 'paid') return { payment, alreadySettled: true };

  payment.status = 'paid';
  payment.paidAt = payment.paidAt || new Date();
  payment.verifiedAt = new Date();
  payment.method = method || payment.method;
  if (razorpay) payment.razorpay = { ...payment.razorpay, ...razorpay };
  payment.platformFee = 0;

  let rental = null;
  let property = null;
  let purchase = null;
  if (payment.rental) {
    rental = await Rental.findById(payment.rental);
    if (rental) property = await Property.findById(rental.property);
  } else if (payment.purchase || payment.metadata?.purchaseId) {
    purchase = await Purchase.findById(payment.purchase || payment.metadata.purchaseId);
    if (purchase) property = await Property.findById(purchase.property);
  } else if (payment.property) {
    property = await Property.findById(payment.property);
  }

  const { payer, recipient, recipientRole } = await resolveParties(payment, { rental, property, purchase });
  payment.payer = payment.user;
  payment.payerName = payer?.name || '';
  payment.recipient = recipient?._id;
  payment.recipientName = recipient?.name || 'Service provider';
  payment.recipientRole = recipientRole;

  if (rental && payment.type === 'rent' && payment.scheduleItemId) {
    const item = rental.paymentSchedule.id(payment.scheduleItemId);
    if (item && item.status !== 'paid') {
      item.status = 'paid';
      item.paidAt = payment.paidAt;
      item.payment = payment._id;
      item.paidAmount = payment.amount;
      item.lateFee = payment.metadata?.lateFee || item.lateFee || 0;
      await rental.save();
    }
  }

  if (rental && payment.type === 'security_deposit') {
    rental.deposit.status = 'held';
    rental.deposit.heldAmount = (rental.deposit.heldAmount || 0) + payment.amount;
    await rental.save();
  }

  if (purchase) {
    payment.purchase = purchase._id;
    if (payment.type === 'booking') {
      purchase.bookingPaidAmount = (purchase.bookingPaidAmount || 0) + payment.amount;
      if (purchase.status === 'booking') purchase.status = 'installments';
    }
    if (payment.type === 'purchase_installment' && payment.installmentId) {
      const item = purchase.installments.id(payment.installmentId);
      if (item && item.status !== 'paid') {
        item.paidAmount = (item.paidAmount || 0) + payment.amount;
        item.paidAt = payment.paidAt;
        item.payment = payment._id;
        item.status = item.paidAmount >= item.amount ? 'paid' : 'partial';
      }
    }
    if (!purchase.installments.length && purchase.bookingPaidAmount >= purchase.totalAmount) {
      purchase.status = 'completed';
      purchase.completedAt = new Date();
    }
    if (purchase.status !== 'completed' && purchase.paidAmount >= purchase.totalAmount) {
      purchase.status = 'completed';
      purchase.completedAt = new Date();
    }
    await purchase.save();
    if (purchase.status === 'completed') await createBrokeragePayout(purchase, req);
  }

  await payment.save();

  const txType =
    payment.type === 'security_deposit' ? 'deposit_credit'
      : payment.type === 'booking' || payment.type === 'purchase_installment' ? 'booking_credit'
        : 'rent_credit';
  await Transaction.create({
    transactionCode: transactionCode(),
    payment: payment._id,
    user: recipient?._id || payment.user,
    payer: payment.user,
    recipient: recipient?._id,
    recipientRole,
    property: property?._id,
    rental: rental?._id,
    type: txType,
    direction: 'credit',
    amount: payment.amount,
    description: `${payment.type.replace(/_/g, ' ')} payment ${payment.receiptNumber}`,
    reference: payment.razorpay?.paymentId || payment.receiptNumber,
    metadata: { method: payment.method, gateway: payment.gateway, purchase: purchase?._id },
  });

  await notifyUser(payment.user, {
    type: 'payment',
    title: 'Payment successful',
    message: `₹${money(payment.amount)} paid to ${payment.recipientName || 'the recipient'} for ${property?.title || payment.type.replace(/_/g, ' ')}. Receipt ${payment.receiptNumber}. No fees were deducted.`,
    link: '/dashboard/payments',
    meta: { paymentId: payment._id },
  });

  if (recipient?._id && String(recipient._id) !== String(payment.user)) {
    await notifyUser(recipient._id, {
      type: 'payment',
      title: payment.type === 'maintenance' ? 'Maintenance payment received' : 'Payment received',
      message: `${payer?.name || 'A customer'} paid ₹${money(payment.amount)} for ${property?.title || payment.type.replace(/_/g, ' ')}. Full amount credited; PropertyHub deducted nothing.`,
      link: '/dashboard/payments',
    });
  }

  if (payment.type === 'maintenance' && recipient?.role === 'staff') {
    const payout = await Payout.findOne({ sourceType: 'maintenance', payment: payment._id });
    if (!payout) {
      await Payout.create({
        payoutCode: payoutCode(),
        recipient: recipient._id,
        recipientRole: 'staff',
        amount: payment.amount,
        sourceType: 'maintenance',
        sourceId: payment._id,
        payment: payment._id,
        description: `Approved maintenance payment – ${payment.receiptNumber}`,
        requestedBy: req?.user?._id,
        metadata: { property: property?._id },
      });
    }
  }

  await audit(req, {
    action: 'payment.settled',
    entity: 'Payment',
    entityId: payment._id,
    description: `${payment.type} ${payment.receiptNumber} ₹${payment.amount} payer:${payer?.name || payment.user} recipient:${payment.recipientName}`,
    meta: { gateway: payment.gateway, method: payment.method, platformFee: 0 },
  });

  emitPaymentUpdate(payment);
  logger.info(`Payment settled ${payment.receiptNumber} ₹${payment.amount} (${payment.gateway})`);
  return { payment, rental, property, purchase, payer, recipient };
}

/** Create a refund transaction, update payment status and notify both parties. */
async function refundPaymentRecord(payment, { amount, reason, req, razorpayRefundId } = {}) {
  if (!['paid', 'partially_refunded'].includes(payment.status)) throw ApiError.badRequest('Only paid payments can be refunded');
  const alreadyRefunded = payment.refund?.amount || 0;
  const refundAmount = Number(amount) || payment.amount;
  if (refundAmount + alreadyRefunded > payment.amount) throw ApiError.badRequest('Refund exceeds the paid amount');

  payment.refund = {
    amount: refundAmount + alreadyRefunded,
    reason,
    at: new Date(),
    by: req?.user?._id,
    razorpayRefundId,
    status: razorpayRefundId ? 'processed' : 'pending',
  };
  payment.status = payment.refund.amount >= payment.amount ? 'refunded' : 'partially_refunded';
  await payment.save();

  await Transaction.create({
    transactionCode: transactionCode(),
    payment: payment._id,
    user: payment.payer || payment.user,
    payer: payment.payer || payment.user,
    recipient: payment.recipient,
    recipientRole: payment.recipientRole,
    property: payment.property,
    rental: payment.rental,
    type: 'refund',
    direction: 'debit',
    amount: refundAmount,
    description: `Refund for ${payment.receiptNumber}: ${reason || 'requested by admin'}`,
    metadata: { razorpayRefundId },
  });

  await notifyUser(payment.user, {
    type: 'payment',
    title: 'Refund processed',
    message: `₹${money(refundAmount)} was refunded for ${payment.receiptNumber}.`,
    link: '/dashboard/payments',
  });
  if (payment.recipient && String(payment.recipient) !== String(payment.user)) {
    await notifyUser(payment.recipient, {
      type: 'payment',
      title: 'Payment refunded',
      message: `₹${money(refundAmount)} was refunded to ${payment.payerName || 'the payer'} for ${payment.receiptNumber}.`,
      link: '/dashboard/payments',
    });
  }
  await audit(req, { action: 'payment.refunded', entity: 'Payment', entityId: payment._id, description: `₹${refundAmount} – ${reason || ''}` });
  emitPaymentUpdate(payment);
  return payment;
}

module.exports = { settlePayment, refundPaymentRecord, createBrokeragePayout, emitPaymentUpdate };
