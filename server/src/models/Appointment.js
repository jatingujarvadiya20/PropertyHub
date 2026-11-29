'use strict';

const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema(
  {
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    scheduledAt: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, default: 30, min: 15, max: 240 },
    mode: { type: String, enum: ['in_person', 'video', 'phone'], default: 'in_person' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rescheduled', 'no_show'],
      default: 'pending',
      index: true,
    },
    notes: String,
    meetingLink: String,
    cancelReason: String,
    rescheduleReason: String,
    previousScheduledAt: Date,
    reminderSentAt: Date,
    feedback: String,
  },
  { timestamps: true }
);

appointmentSchema.index({ user: 1, status: 1 });
appointmentSchema.index({ agent: 1, scheduledAt: 1 });
appointmentSchema.index({ owner: 1, scheduledAt: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
