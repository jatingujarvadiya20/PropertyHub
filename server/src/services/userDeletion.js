'use strict';

/*
 * Permanent admin account deletion.
 *
 * User references in business records are moved to a hidden system placeholder
 * so listings, leases and payment history stay intact. Personal records
 * (sessions, chats, favourites, notifications, reviews) are removed.
 */

const crypto = require('crypto');
const mongoose = require('mongoose');

const User = require('../models/User');
const Property = require('../models/Property');
const Rental = require('../models/Rental');
const RentalAgreement = require('../models/RentalAgreement');
const RentalApplication = require('../models/RentalApplication');
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const Purchase = require('../models/Purchase');
const Transaction = require('../models/Transaction');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Inquiry = require('../models/Inquiry');
const Appointment = require('../models/Appointment');
const Document = require('../models/Document');
const AuditLog = require('../models/AuditLog');
const SystemSetting = require('../models/SystemSetting');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Favorite = require('../models/Favorite');
const Tenant = require('../models/Tenant');
const Review = require('../models/Review');

const { emitStatsUpdated } = require('../utils/notify');

const DELETED_EMAIL = 'deleted-user@propertyhub.invalid';
const DELETED_NAME = 'Deleted User';

async function ensureDeletedUser() {
  let placeholder = await User.findOne({ email: DELETED_EMAIL });
  if (!placeholder) {
    placeholder = await User.create({
      name: DELETED_NAME,
      email: DELETED_EMAIL,
      phone: '',
      password: crypto.randomBytes(32).toString('hex'),
      role: 'customer',
      approvalStatus: 'not_required',
      isEmailVerified: false,
      isActive: false,
      isBlocked: true,
      isSystem: true,
      avatar: '',
      bio: '',
      address: {},
    });
    return placeholder._id;
  }
  if (!placeholder.isSystem || placeholder.isActive || !placeholder.isBlocked) {
    placeholder.isSystem = true;
    placeholder.isActive = false;
    placeholder.isBlocked = true;
    await placeholder.save();
  }
  return placeholder._id;
}

async function setFields(Model, fields, from, to) {
  await Promise.all(fields.map((field) => Model.updateMany({ [field]: from }, { $set: { [field]: to } })));
}

async function setArrayItem(Model, arrayPath, itemField, from, to) {
  await Model.updateMany(
    { [`${arrayPath}.${itemField}`]: from },
    { $set: { [`${arrayPath}.$[item].${itemField}`]: to } },
    { arrayFilters: [{ [`item.${itemField}`]: from }] }
  );
}

async function recalcRatings(propertyIds) {
  const ObjectId = mongoose.Types.ObjectId;
  await Promise.all(propertyIds.map(async (propertyId) => {
    const stats = await Review.aggregate([
      { $match: { property: new ObjectId(String(propertyId)), status: 'approved' } },
      { $group: { _id: '$property', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await Property.findByIdAndUpdate(propertyId, {
      rating: Math.round((stats[0]?.avg || 0) * 10) / 10,
      reviewCount: stats[0]?.count || 0,
    });
  }));
}

/** Permanently deletes a user and preserves linked business records. */
async function deleteUser(userId) {
  const to = await ensureDeletedUser();
  const from = userId;

  // Personal data is removed rather than reassigned.
  const [favorites, notifications, tenants, documents, reviews, conversations] = await Promise.all([
    Favorite.deleteMany({ user: from }),
    Notification.deleteMany({ user: from }),
    Tenant.deleteMany({ user: from }),
    Document.deleteMany({ owner: from }),
    Review.find({ user: from }).select('property status'),
    Conversation.find({ 'participants.user': from }).select('_id'),
  ]);

  const ratedProperties = [...new Set(reviews.filter((r) => r.status === 'approved').map((r) => String(r.property)))];

  if (conversations.length) {
    const ids = conversations.map((c) => c._id);
    await Message.deleteMany({ conversation: { $in: ids } });
    await Conversation.deleteMany({ _id: { $in: ids } });
  }
  await Message.updateMany({ sender: from }, { $set: { sender: to } });
  await Message.updateMany({ readBy: from }, { $pull: { readBy: from } });

  // Business records keep their history under the hidden placeholder account.
  await Promise.all([
    setFields(User, ['approvedBy'], from, to),
    setFields(AuditLog, ['actor'], from, to),
    setFields(SystemSetting, ['updatedBy'], from, to),
    setFields(Property, ['owner', 'agent', 'createdBy', 'approvedBy'], from, to),
    setArrayItem(Property, 'history', 'by', from, to),
    setFields(Rental, ['owner', 'tenant', 'agent', 'cancellation.by'], from, to),
    setArrayItem(Rental, 'renewalHistory', 'by', from, to),
    setFields(RentalAgreement, ['owner', 'tenant', 'rejectedBy', 'createdBy'], from, to),
    setFields(RentalApplication, ['applicant', 'owner', 'agent', 'reviewedBy'], from, to),
    setFields(Payment, ['user', 'payer', 'recipient', 'createdBy', 'refund.by', 'dispute.openedBy', 'dispute.resolvedBy'], from, to),
    setFields(Payout, ['recipient', 'requestedBy', 'approvedBy'], from, to),
    setFields(Purchase, ['buyer', 'owner', 'agent', 'createdBy'], from, to),
    setFields(Transaction, ['user', 'payer', 'recipient'], from, to),
    setFields(MaintenanceRequest, ['by', 'tenant', 'owner', 'assignedTo'], from, to),
    setArrayItem(MaintenanceRequest, 'history', 'by', from, to),
    setFields(Inquiry, ['user', 'assignedTo', 'owner'], from, to),
    setArrayItem(Inquiry, 'responses', 'by', from, to),
    setFields(Appointment, ['user', 'agent', 'owner'], from, to),
    setFields(Document, ['verifiedBy'], from, to),
    setFields(Review, ['moderatedBy'], from, to),
  ]);

  await Review.deleteMany({ user: from });
  if (ratedProperties.length) {
    await recalcRatings(ratedProperties);
    emitStatsUpdated('rating');
  }

  await User.deleteOne({ _id: from });

  return {
    deletedUser: String(from),
    removed: {
      favorites: favorites.deletedCount,
      notifications: notifications.deletedCount,
      tenants: tenants.deletedCount,
      documents: documents.deletedCount,
      reviews: reviews.length,
      conversations: conversations.length,
    },
    reassignedTo: String(to),
  };
}

module.exports = { deleteUser, ensureDeletedUser, DELETED_EMAIL };
