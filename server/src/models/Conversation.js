'use strict';

const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        unread: { type: Number, default: 0 },
        lastReadAt: Date,
      },
    ],
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property' },
    subject: String,
    lastMessage: String,
    lastMessageAt: { type: Date, default: Date.now },
    lastSender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

conversationSchema.index({ 'participants.user': 1, lastMessageAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);
