'use strict';

const mongoose = require('mongoose');

const inquirySchema = new mongoose.Schema(
  {
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    message: { type: String, required: true, maxlength: 3000 },
    type: {
      type: String,
      enum: ['info', 'visit', 'callback', 'offer', 'contact'],
      default: 'info',
      index: true,
    },
    subject: String,
    budget: { min: Number, max: Number },
    status: {
      type: String,
      enum: ['new', 'contacted', 'qualified', 'converted', 'closed', 'spam'],
      default: 'new',
      index: true,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    responses: [
      {
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        message: String,
        at: { type: Date, default: Date.now },
      },
    ],
    source: { type: String, default: 'website' },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

inquirySchema.index({ createdAt: -1 });

module.exports = mongoose.model('Inquiry', inquirySchema);
