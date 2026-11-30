'use strict';

const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const crypto = require('crypto');

let razorpay = null;
if (env.integrations.razorpay) {
  const Razorpay = require('razorpay');
  razorpay = new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret });
}

const isLive = Boolean(razorpay);
const liveKeyBlocked = Boolean(
  env.razorpay.keyId.startsWith('rzp_live_') && !env.razorpay.allowLive
);

function requireGateway() {
  if (razorpay) return razorpay;
  if (liveKeyBlocked) {
    throw ApiError.serviceUnavailable(
      'A live Razorpay key is configured but live payments are disabled. Configure test keys or set ALLOW_LIVE_RAZORPAY=true deliberately.'
    );
  }
  throw ApiError.serviceUnavailable(
    'Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server/.env. Simulated payments are disabled.'
  );
}

/** Create a real Razorpay order. Amount is in INR; Razorpay receives paise. */
async function createOrder({ amount, receipt, notes = {} }) {
  const client = requireGateway();
  const amountPaise = Math.round(Number(amount) * 100);
  if (amountPaise < 100) throw ApiError.badRequest('Amount must be at least ₹1');
  const order = await client.orders.create({
    amount: amountPaise,
    currency: env.razorpay.currency,
    receipt,
    notes,
    payment_capture: 1,
  });
  return { id: order.id, amount: order.amount, currency: order.currency, mode: 'razorpay' };
}

/**
 * Create a real Razorpay payment link. Amount is in INR; Razorpay receives paise.
 * Razorpay sends the link to the customer by SMS/email when contact details exist.
 */
async function createPaymentLink({ amount, description, referenceId, customer, expireBy, notes = {} }) {
  const client = requireGateway();
  const amountPaise = Math.round(Number(amount) * 100);
  if (amountPaise < 100) throw ApiError.badRequest('Amount must be at least ₹1');
  if (!customer?.name) throw ApiError.badRequest('A named PropertyHub user is required for a payment link');
  const expiry = new Date(expireBy);
  if (Number.isNaN(expiry.getTime())) throw ApiError.badRequest('Enter a valid payment link expiry');

  if (typeof client.paymentLink?.create !== 'function') {
    throw ApiError.serviceUnavailable('Installed Razorpay SDK does not support payment links. Update the razorpay package.');
  }
  const link = await client.paymentLink.create({
    amount: amountPaise,
    currency: env.razorpay.currency,
    accept_partial: false,
    expire_by: Math.floor(expiry.getTime() / 1000),
    reference_id: referenceId,
    description,
    customer: {
      name: customer.name,
      email: customer.email || undefined,
      contact: customer.phone || undefined,
    },
    notify: { sms: Boolean(customer.phone), email: Boolean(customer.email) },
    reminder_enable: true,
    notes,
  });

  return {
    id: link.id,
    url: link.short_url || link.url || '',
    status: link.status || 'active',
    orderId: link.order_id || '',
    expiresAt: link.expire_by ? new Date(Number(link.expire_by) * 1000) : expiry,
  };
}

/** Verify the HMAC sent by Razorpay Checkout. No simulated signatures exist. */
function verifySignature({ orderId, paymentId, signature }) {
  requireGateway();
  if (!signature || typeof signature !== 'string') return { valid: false, mode: 'razorpay' };
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const valid = expected.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  return { valid, mode: 'razorpay' };
}

async function fetchPayment(paymentId) {
  const client = requireGateway();
  return client.payments.fetch(paymentId);
}

async function refundPayment(paymentId, amount, notes = {}) {
  const client = requireGateway();
  return client.payments.refund(paymentId, { amount: Math.round(amount * 100), notes });
}

/** Initiate a real Razorpay payout. A fund account must be supplied by the super admin. */
async function createPayout({ amount, fundAccountId, description, notes = {} }) {
  const client = requireGateway();
  if (!fundAccountId) throw ApiError.badRequest('A verified Razorpay fund account ID is required');
  if (!process.env.RAZORPAY_ACCOUNT_NUMBER) {
    throw ApiError.serviceUnavailable('RAZORPAY_ACCOUNT_NUMBER is not configured. Payouts cannot be sent until it is set on the server.');
  }
  if (!client.api || typeof client.api.post !== 'function') {
    throw ApiError.serviceUnavailable('Installed Razorpay SDK cannot create payouts. Update the razorpay package.');
  }
  return client.api.post({
    url: '/payouts',
    data: {
      account_number: process.env.RAZORPAY_ACCOUNT_NUMBER,
      amount: Math.round(amount * 100),
      currency: env.razorpay.currency,
      purpose: 'payout',
      fund_account: { id: fundAccountId },
      description,
      notes,
    },
  });
}

function verifyWebhookSignature(rawBody, signature) {
  if (!env.razorpay.webhookSecret) return false;
  if (!signature || typeof signature !== 'string') return false;
  const expected = crypto.createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  return expected.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

function publicConfig() {
  return {
    enabled: isLive,
    keyId: isLive ? env.razorpay.keyId : null,
    mode: isLive ? 'razorpay' : 'unavailable',
    currency: env.razorpay.currency,
    liveKeyBlocked,
    webhookConfigured: Boolean(env.razorpay.webhookSecret),
    notice: isLive
      ? 'Secure checkout is active. UPI, cards and net banking are supported where available. No platform fee, subscription, listing fee or commission is deducted.'
      : liveKeyBlocked
        ? 'Live Razorpay keys are present but live payments are disabled. Add test keys to server/.env (or opt in deliberately). Simulated success is disabled.'
        : 'Payment gateway is not configured. Real payments are unavailable until Razorpay test keys are added to server/.env. Simulated success is disabled.',
  };
}

function gatewaySettings() {
  const keyId = env.razorpay.keyId;
  return {
    ...publicConfig(),
    keyIdMasked: keyId ? `${keyId.slice(0, 8)}…${keyId.slice(-4)}` : null,
    allowLive: env.razorpay.allowLive,
    keysPresent: Boolean(keyId && env.razorpay.keySecret),
  };
}

module.exports = {
  createOrder,
  createPaymentLink,
  verifySignature,
  fetchPayment,
  refundPayment,
  createPayout,
  verifyWebhookSignature,
  publicConfig,
  gatewaySettings,
  isLive,
  liveKeyBlocked,
};
