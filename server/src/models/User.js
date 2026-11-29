'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const ROLES = ['superadmin', 'owner', 'agent', 'customer', 'staff'];
const APPROVAL_ROLES = ['owner', 'agent'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    phone: { type: String, trim: true, maxlength: 20 },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ROLES, default: 'customer', index: true },
    avatar: { type: String, default: '' },
    bio: { type: String, maxlength: 600, default: '' },
    address: {
      line1: String,
      city: String,
      state: String,
      country: { type: String, default: 'India' },
      zip: String,
    },
    company: { type: String, maxlength: 120 },
    licenseNumber: { type: String, maxlength: 60 },
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    commissionRate: { type: Number, min: 0, max: 25, default: 2.5 },
    staffSkills: [{ type: String, trim: true }],
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'not_required'],
      default: function () {
        return APPROVAL_ROLES.includes(this.role) ? 'pending' : 'not_required';
      },
      index: true,
    },
    approvalNote: { type: String, default: '' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,
    isEmailVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false },
    isSystem: { type: Boolean, default: false, index: true },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetOtp: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    passwordResetAttempts: { type: Number, select: false, default: 0 },
    lastLoginAt: Date,
    preferences: {
      emailNotifications: { type: Boolean, default: true },
      pushNotifications: { type: Boolean, default: true },
      currency: { type: String, default: 'INR' },
    },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

userSchema.index({ role: 1, approvalStatus: 1 });
userSchema.index({ name: 'text', email: 'text' });

userSchema.virtual('isApproved').get(function () {
  return !APPROVAL_ROLES.includes(this.role) || this.approvalStatus === 'approved';
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.createEmailToken = function () {
  const raw = crypto.randomBytes(32).toString('hex');
  this.emailVerificationToken = crypto.createHash('sha256').update(raw).digest('hex');
  this.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return raw;
};

userSchema.methods.createPasswordResetOtp = function () {
  const raw = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  this.passwordResetOtp = crypto.createHash('sha256').update(raw).digest('hex');
  this.passwordResetExpires = new Date(Date.now() + 10 * 60 * 1000);
  this.passwordResetAttempts = 0;
  return raw;
};

userSchema.methods.toSafeJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.emailVerificationToken;
  delete obj.emailVerificationExpires;
  delete obj.passwordResetOtp;
  delete obj.passwordResetExpires;
  delete obj.passwordResetAttempts;
  return obj;
};

userSchema.statics.ROLES = ROLES;
userSchema.statics.APPROVAL_ROLES = APPROVAL_ROLES;

module.exports = mongoose.model('User', userSchema);
