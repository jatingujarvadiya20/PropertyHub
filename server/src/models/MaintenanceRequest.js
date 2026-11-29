'use strict';

const mongoose = require('mongoose');

const historySchema = new mongoose.Schema(
  {
    status: String,
    note: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const maintenanceSchema = new mongoose.Schema(
  {
    ticketId: { type: String, required: true, unique: true, index: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    rental: { type: mongoose.Schema.Types.ObjectId, ref: 'Rental', index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    title: { type: String, required: true, maxlength: 140 },
    description: { type: String, required: true, maxlength: 3000 },
    category: {
      type: String,
      enum: ['plumbing', 'electrical', 'appliance', 'structural', 'cleaning', 'hvac', 'pest_control', 'other'],
      default: 'other',
    },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium', index: true },
    status: {
      type: String,
      enum: ['pending', 'assigned', 'in_progress', 'completed', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },
    images: [{ url: String, publicId: String }],
    completionImages: [{ url: String, publicId: String }],
    deadline: Date,
    assignedAt: Date,
    startedAt: Date,
    completedAt: Date,
    resolutionNotes: String,
    cost: { type: Number, default: 0, min: 0 },
    ownerApproval: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    ownerApprovalNote: String,
    ownerApprovedAt: Date,
    rating: { type: Number, min: 1, max: 5 },
    feedback: String,
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

maintenanceSchema.index({ assignedTo: 1, status: 1 });
maintenanceSchema.index({ tenant: 1, status: 1 });
maintenanceSchema.index({ owner: 1, status: 1 });

module.exports = mongoose.model('MaintenanceRequest', maintenanceSchema);
