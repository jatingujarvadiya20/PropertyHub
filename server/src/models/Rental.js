'use strict';

const mongoose = require('mongoose');

const scheduleItemSchema = new mongoose.Schema(
  {
    period: { type: String, required: true }, // e.g. 2026-01
    dueDate: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0 },
    lateFee: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'paid', 'partial', 'overdue', 'waived'],
      default: 'pending',
    },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    paidAt: Date,
    paidAmount: { type: Number, default: 0 },
    notes: String,
    reminderSentAt: Date,
    overdueNotifiedAt: Date,
  },
  { _id: true, timestamps: true }
);

const rentalSchema = new mongoose.Schema(
  {
    rentalCode: { type: String, required: true, unique: true, index: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    agreement: { type: mongoose.Schema.Types.ObjectId, ref: 'RentalAgreement' },
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'RentalApplication' },

    rentAmount: { type: Number, required: true, min: 0 },
    depositAmount: { type: Number, default: 0, min: 0 },
    maintenanceCharge: { type: Number, default: 0, min: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    dueDay: { type: Number, min: 1, max: 28, default: 5 },
    status: {
      type: String,
      enum: ['pending', 'active', 'ending', 'ended', 'terminated'],
      default: 'pending',
      index: true,
    },

    paymentSchedule: { type: [scheduleItemSchema], default: [] },
    lateFeeConfig: {
      graceDays: { type: Number, default: 5, min: 0 },
      penaltyType: { type: String, enum: ['fixed', 'percent'], default: 'percent' },
      amount: { type: Number, default: 2, min: 0 }, // ₹ or % of rent
      maxLateFee: { type: Number, default: 5000 },
    },
    deposit: {
      status: { type: String, enum: ['pending', 'held', 'partially_refunded', 'refunded'], default: 'pending' },
      heldAmount: { type: Number, default: 0 },
      refundedAmount: { type: Number, default: 0 },
      refundedAt: Date,
      deductions: [{ label: String, amount: Number }],
      notes: String,
    },
    terminatedAt: Date,
    terminationReason: String,
    expiryNotifiedAt: Date,
    cancellation: {
      requestedAt: Date,
      finalizedAt: Date,
      noticeUntil: Date,
      reason: String,
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      duesAtCancellation: { type: Number, default: 0 },
      refundAmount: { type: Number, default: 0 },
      depositPending: { type: Boolean, default: false },
    },
    renewalHistory: [
      {
        previousEndDate: Date,
        newEndDate: Date,
        newRent: Number,
        renewedAt: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    notes: String,
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

rentalSchema.index({ owner: 1, status: 1 });
rentalSchema.index({ tenant: 1, status: 1 });
rentalSchema.index({ property: 1, status: 1 });

rentalSchema.virtual('isOverdue').get(function () {
  return this.paymentSchedule?.some((i) => i.status === 'overdue');
});

rentalSchema.virtual('outstanding').get(function () {
  return (this.paymentSchedule || [])
    .filter((i) => ['pending', 'overdue', 'partial'].includes(i.status))
    .reduce((sum, i) => sum + i.amount + (i.lateFee || 0) - (i.paidAmount || 0), 0);
});

module.exports = mongoose.model('Rental', rentalSchema);
