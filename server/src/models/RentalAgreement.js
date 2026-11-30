'use strict';

const mongoose = require('mongoose');

const signatureSchema = new mongoose.Schema(
  {
    name: String,
    signedAt: Date,
    ip: String,
    userAgent: String,
    accepted: { type: Boolean, default: false },
  },
  { _id: false }
);

const agreementSchema = new mongoose.Schema(
  {
    agreementNumber: { type: String, required: true, unique: true, index: true },
    rental: { type: mongoose.Schema.Types.ObjectId, ref: 'Rental', index: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'RentalApplication' },

    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, default: 0, min: 0 },
    dueDay: { type: Number, default: 5, min: 1, max: 28 },
    noticePeriodDays: { type: Number, default: 30 },
    rentEscalationPercent: { type: Number, default: 0 },
    terms: { type: String, required: true },
    clauses: [{ title: String, body: String }],
    status: {
      type: String,
      enum: ['draft', 'pending_owner', 'pending_tenant', 'active', 'rejected', 'expired', 'terminated'],
      default: 'draft',
      index: true,
    },
    signatures: {
      owner: signatureSchema,
      tenant: signatureSchema,
    },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: String,
    version: { type: Number, default: 1 },
    sentAt: Date,
    activatedAt: Date,
    terminatedAt: Date,
    terminationReason: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

agreementSchema.index({ owner: 1, status: 1 });
agreementSchema.index({ tenant: 1, status: 1 });

agreementSchema.virtual('bothSigned').get(function () {
  return Boolean(this.signatures?.owner?.accepted && this.signatures?.tenant?.accepted);
});

module.exports = mongoose.model('RentalAgreement', agreementSchema);
