'use strict';

const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    transactionCode: { type: String, required: true, unique: true, index: true },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    payer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recipientRole: String,
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property' },
    rental: { type: mongoose.Schema.Types.ObjectId, ref: 'Rental' },
    type: {
      type: String,
      enum: ['rent_credit', 'deposit_credit', 'refund', 'payout', 'adjustment', 'booking_credit'],
      required: true,
      index: true,
    },
    direction: { type: String, enum: ['credit', 'debit'], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: ['pending', 'completed', 'failed', 'reversed'], default: 'completed' },
    description: String,
    reference: String,
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

transactionSchema.index({ createdAt: -1 });
transactionSchema.index({ type: 1, status: 1 });

module.exports = mongoose.model('Transaction', transactionSchema);
