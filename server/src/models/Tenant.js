'use strict';

const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected', 'expired'],
      default: 'pending',
      index: true,
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
    verificationNote: String,
    dateOfBirth: Date,
    gender: { type: String, enum: ['male', 'female', 'other', 'prefer_not_to_say'] },
    occupation: String,
    employer: String,
    monthlyIncome: { type: Number, min: 0 },
    emergencyContact: {
      name: String,
      relation: String,
      phone: String,
    },
    currentAddress: {
      line1: String,
      city: String,
      state: String,
      zip: String,
    },
    previousRentals: [
      {
        address: String,
        landlordName: String,
        landlordPhone: String,
        from: Date,
        to: Date,
        monthlyRent: Number,
        reasonForLeaving: String,
      },
    ],
    documents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }],
    notes: String,
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

tenantSchema.index({ owner: 1, verificationStatus: 1 });

module.exports = mongoose.model('Tenant', tenantSchema);
