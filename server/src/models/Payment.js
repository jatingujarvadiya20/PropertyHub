'use strict';

const mongoose = require('mongoose');

const PAYMENT_TYPES = ['rent', 'security_deposit', 'booking', 'purchase_installment', 'service_charge', 'late_fee', 'maintenance', 'other'];
const PAYMENT_STATUS = ['created', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded'];

const paymentSchema = new mongoose.Schema(
  {
    receiptNumber: { type: String, required: true, unique: true, index: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    payer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    payerName: String,
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    recipientName: String,
    recipientRole: String,
    rental: { type: mongoose.Schema.Types.ObjectId, ref: 'Rental', index: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', index: true },
    purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', index: true },
    installmentId: String,
    agreement: { type: mongoose.Schema.Types.ObjectId, ref: 'RentalAgreement' },
    type: { type: String, enum: PAYMENT_TYPES, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: PAYMENT_STATUS, default: 'created', index: true },
    method: { type: String, enum: ['razorpay', 'cash', 'bank_transfer', 'upi', 'cheque'], default: 'razorpay' },
    gateway: { type: String, enum: ['razorpay', 'manual'], default: 'razorpay' },

    razorpay: {
      orderId: String,
      paymentId: String,
      signature: String,
      linkId: String,
      linkUrl: String,
      linkStatus: String,
      expiresAt: Date,
    },
    scheduleItemId: { type: mongoose.Schema.Types.ObjectId },
    schedulePeriod: String,
    dueDate: Date,
    paidAt: Date,
    verifiedAt: Date,
    description: String,
    notes: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    refund: {
      amount: { type: Number, default: 0 },
      reason: String,
      at: Date,
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      razorpayRefundId: String,
      status: { type: String, enum: ['none', 'pending', 'processed', 'failed'], default: 'none' },
    },
    // Kept only for historical records. New payments always charge zero fees.
    platformFee: { type: Number, default: 0 },
    dispute: {
      status: { type: String, enum: ['none', 'open', 'under_review', 'resolved'], default: 'none' },
      reason: String,
      openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      openedAt: Date,
      resolution: String,
      resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      resolvedAt: Date,
    },
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ status: 1, type: 1 });
paymentSchema.index({ rental: 1, status: 1 });

paymentSchema.statics.TYPES = PAYMENT_TYPES;
paymentSchema.statics.STATUS = PAYMENT_STATUS;

module.exports = mongoose.model('Payment', paymentSchema);
