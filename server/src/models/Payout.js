'use strict';

const mongoose = require('mongoose');

const PAYOUT_STATUS = ['pending', 'approved', 'processing', 'paid', 'failed', 'cancelled'];
const PAYOUT_SOURCE = ['rent', 'sale', 'maintenance', 'brokerage', 'refund_adjustment'];

const payoutSchema = new mongoose.Schema(
  {
    payoutCode: { type: String, required: true, unique: true, index: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientRole: { type: String, enum: ['owner', 'agent', 'staff'], required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: PAYOUT_STATUS, default: 'pending', index: true },
    sourceType: { type: String, enum: PAYOUT_SOURCE, required: true },
    sourceId: { type: mongoose.Schema.Types.ObjectId },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    maintenanceRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'MaintenanceRequest' },
    purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase' },
    description: String,
    fundAccountId: String,
    razorpayPayoutId: String,
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,
    paidAt: Date,
    failureReason: String,
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

payoutSchema.index({ recipient: 1, createdAt: -1 });
payoutSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Payout', payoutSchema);
