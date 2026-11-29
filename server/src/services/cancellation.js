'use strict';

const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');
const { applyOverdueStatus } = require('../utils/rent');
const razorpayService = require('./razorpay');
const { refundPaymentRecord } = require('./payment');

const money = (value) => Math.max(0, Math.round((Number(value) || 0) * 100) / 100);

/** The monthly rent due date for the month in which cancellation is requested. */
function monthlyDueDate(rental, asOf) {
  const dueDay = Math.min(Math.max(Number(rental.dueDay) || 5, 1), 28);
  return new Date(asOf.getFullYear(), asOf.getMonth(), dueDay, 23, 59, 59, 999);
}

/** The agreement notice period starts from activation, signature or start date. */
function noticeDeadline(rental, agreement, asOf) {
  const base = agreement?.activatedAt || agreement?.startDate || rental.startDate;
  if (!base) return new Date(asOf);
  const days = Math.max(0, Number(agreement?.noticePeriodDays) || 0);
  return new Date(new Date(base).getTime() + days * 86400000);
}

/**
 * Build a cancellation quote without changing any payment state.
 * Dues are frozen once a lease is closed, so late fees stop accumulating.
 */
async function getCancellationQuote(rental, agreement, asOf = new Date(), { ignoreEligibility = false } = {}) {
  if (applyOverdueStatus(rental, asOf)) await rental.save();

  const outstanding = money(rental.outstanding);
  const heldDeposit = money(rental.deposit?.heldAmount);
  const alreadyRefunded = money(rental.deposit?.refundedAmount);
  const availableDeposit = Math.max(0, heldDeposit - alreadyRefunded);

  // Security deposit is released only after every rent due is cleared.
  // If dues remain, the deposit stays held and no refund is issued.
  const refundAmount = outstanding > 0 ? 0 : availableDeposit;
  const balanceDueAfterAdjustment = outstanding > 0 ? outstanding : 0;

  const monthlyDue = monthlyDueDate(rental, asOf);
  const notice = noticeDeadline(rental, agreement, asOf);
  const earliestDate = new Date(Math.max(monthlyDue.getTime(), notice.getTime()));
  let reason = '';
  if (!ignoreEligibility && asOf < earliestDate) {
    reason = `You can cancel after ${earliestDate.toDateString()} — the monthly rent due date and the agreed notice period must both pass first.`;
  }

  return {
    eligible: !reason,
    reason,
    earliestDate,
    monthlyDueDate: monthlyDue,
    noticeDeadline: notice,
    outstanding,
    heldDeposit,
    alreadyRefunded,
    availableDeposit,
    refundAmount,
    balanceDueAfterAdjustment,
    schedule: (rental.paymentSchedule || [])
      .filter((item) => ['pending', 'overdue', 'partial'].includes(item.status))
      .map((item) => ({
        period: item.period,
        dueDate: item.dueDate,
        amount: money(item.amount),
        lateFee: money(item.lateFee),
        paidAmount: money(item.paidAmount),
        due: money(item.amount + (item.lateFee || 0) - (item.paidAmount || 0)),
      })),
  };
}

/**
 * Refund a deposit across every settled security-deposit payment so Payment,
 * Transaction and Razorpay records stay in sync and cannot be refunded twice.
 */
async function refundDeposit(rental, amount, reason, req) {
  let remaining = money(amount);
  if (remaining <= 0) return 0;

  const payments = await Payment.find({
    rental: rental._id,
    type: 'security_deposit',
    status: { $in: ['paid', 'partially_refunded'] },
  }).sort({ paidAt: 1, createdAt: 1 });

  // Verify the ledger can cover the whole refund before contacting Razorpay,
  // so a partially refunded lease is never left inconsistent.
  const capacity = payments.reduce(
    (total, payment) => total + money(payment.amount - (payment.refund?.amount || 0)),
    0
  );
  if (capacity < remaining) {
    throw ApiError.serviceUnavailable('No settled security-deposit payment is available for this refund. The lease state was not changed.');
  }

  for (const payment of payments) {
    if (remaining <= 0) break;
    const headroom = money(payment.amount - (payment.refund?.amount || 0));
    if (headroom <= 0) continue;
    const part = Math.min(headroom, remaining);

    let gatewayRefundId;
    if (payment.gateway === 'razorpay' && payment.razorpay?.paymentId) {
      const result = await razorpayService.refundPayment(payment.razorpay.paymentId, part, {
        rental: rental.rentalCode,
        reason,
      });
      gatewayRefundId = result.id;
    }
    await refundPaymentRecord(payment, { amount: part, reason, req, razorpayRefundId: gatewayRefundId });
    remaining = money(remaining - part);
  }

  if (remaining > 0) {
    throw ApiError.serviceUnavailable('The deposit could not be refunded in full. No lease state was changed.');
  }
  return money(amount);
}

module.exports = { getCancellationQuote, refundDeposit, monthlyDueDate, noticeDeadline };
