'use strict';

const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    type: {
      type: String,
      enum: ['id_proof', 'address_proof', 'income_proof', 'agreement', 'receipt', 'property_doc', 'kyc', 'other'],
      default: 'other',
    },
    url: { type: String, required: true },
    publicId: String,
    mimeType: String,
    size: Number,
    relatedModel: { type: String, enum: ['Property', 'Rental', 'RentalAgreement', 'Payment', 'Tenant', 'User', 'MaintenanceRequest'] },
    relatedId: { type: mongoose.Schema.Types.ObjectId },
    verified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
    note: String,
  },
  { timestamps: true }
);

documentSchema.index({ owner: 1, type: 1 });

module.exports = mongoose.model('Document', documentSchema);
