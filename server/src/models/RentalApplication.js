'use strict';

const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema(
  {
    applicationNumber: { type: String, required: true, unique: true, index: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    message: { type: String, maxlength: 2000 },
    moveInDate: Date,
    leaseTermMonths: { type: Number, default: 11, min: 1, max: 120 },
    occupants: { type: Number, default: 1, min: 1 },
    employment: {
      employer: String,
      jobTitle: String,
      monthlyIncome: Number,
    },
    documents: [{ name: String, url: String, publicId: String }],
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'approved', 'rejected', 'withdrawn'],
      default: 'submitted',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewNote: String,
    reviewedAt: Date,
    rental: { type: mongoose.Schema.Types.ObjectId, ref: 'Rental' },
    agreement: { type: mongoose.Schema.Types.ObjectId, ref: 'RentalAgreement' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

applicationSchema.index({ owner: 1, status: 1 });
applicationSchema.index({ applicant: 1, status: 1 });
applicationSchema.index({ property: 1, applicant: 1 });

module.exports = mongoose.model('RentalApplication', applicationSchema);
