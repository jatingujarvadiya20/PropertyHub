'use strict';

const mongoose = require('mongoose');

const PURCHASE_STATUS = ['booking', 'installments', 'completed', 'cancelled'];

const purchaseSchema = new mongoose.Schema(
  {
    purchaseCode: { type: String, required: true, unique: true, index: true },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    totalAmount: { type: Number, required: true, min: 1 },
    bookingAmount: { type: Number, default: 0, min: 0 },
    bookingPaidAmount: { type: Number, default: 0, min: 0 },
    brokerageRate: { type: Number, default: 0, min: 0, max: 25 },
    brokerageAmount: { type: Number, default: 0, min: 0 },
    brokeragePayoutCreated: { type: Boolean, default: false },
    status: { type: String, enum: PURCHASE_STATUS, default: 'booking', index: true },
    installments: [{
      label: { type: String, default: 'Installment' },
      dueDate: Date,
      amount: { type: Number, required: true, min: 1 },
      status: { type: String, enum: ['pending', 'partial', 'paid', 'waived'], default: 'pending' },
      paidAmount: { type: Number, default: 0 },
      paidAt: Date,
      payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    }],
    notes: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    completedAt: Date,
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

purchaseSchema.virtual('paidAmount').get(function paidAmount() {
  const bookingPaid = this.bookingPaidAmount || 0;
  const installments = (this.installments || []).reduce((sum, item) => sum + (item.paidAmount || 0), 0);
  return bookingPaid + installments;
});

purchaseSchema.virtual('remainingAmount').get(function remainingAmount() {
  return Math.max(0, (this.totalAmount || 0) - (this.paidAmount || 0));
});

purchaseSchema.index({ buyer: 1, createdAt: -1 });
purchaseSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
