'use strict';

const crypto = require('crypto');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { signAccessToken, signRefreshToken, verifyRefreshToken, setRefreshCookie, clearRefreshCookie } = require('../utils/tokens');
const { sendVerificationEmail, sendPasswordResetOtp } = require('../utils/mailer');
const { notifyUser } = require('../utils/notify');
const audit = require('../utils/audit');
const env = require('../config/env');
const logger = require('../utils/logger');

const issueSession = (res, user) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setRefreshCookie(res, refreshToken);
  return accessToken;
};

const authPayload = (user, accessToken) => ({
  accessToken,
  user: user.toSafeJSON(),
  integrations: env.integrations,
});

/** POST /api/auth/register */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, company, licenseNumber } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const user = new User({
    name,
    email,
    phone,
    password,
    role,
    company,
    licenseNumber,
    approvalStatus: User.APPROVAL_ROLES.includes(role) ? 'pending' : 'not_required',
  });
  const rawToken = user.createEmailToken();
  await user.save();

  const verifyUrl = `${env.clientUrl}/verify-email?token=${rawToken}`;
  const accessToken = issueSession(res, user);
  res.status(201).json({
    success: true,
    message:
      (User.APPROVAL_ROLES.includes(role)
        ? 'Account created. Your professional account is pending admin approval.'
        : 'Account created. Please verify your email.'),
    data: {
      ...authPayload(user, accessToken),
      verificationRequired: true,
      ...(env.isProd ? {} : { devVerificationUrl: verifyUrl }),
    },
  });

  setImmediate(() => {
    const tasks = [
      sendVerificationEmail(user, rawToken).then((result) => {
        const delivery = result?.delivery;
        if (delivery && !delivery.delivered) {
          logger.warn(`[register] Verification email not delivered to ${user.email}: ${delivery.error || delivery.reason}`);
        }
      }),
      audit(req, { action: 'auth.register', entity: 'User', entityId: user._id, description: `${role} registered` }),
    ];

    if (User.APPROVAL_ROLES.includes(role)) {
      tasks.push(
        User.find({ role: 'superadmin', isActive: true })
          .select('_id')
          .then((admins) =>
            Promise.all(
              admins.map((a) =>
                notifyUser(a._id, {
                  type: 'approval',
                  title: 'New professional account',
                  message: `${name} registered as ${role} and needs verification.`,
                  link: '/dashboard/users?approval=pending',
                })
              )
            )
          )
      );
    }

    Promise.all(tasks).catch((err) => {
      logger.error(`[register] Post-registration processing failed for ${user._id}: ${err.message}`);
    });
  });
});

/** POST /api/auth/login */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user) throw ApiError.unauthorized('Invalid email or password');
  if (!(await user.comparePassword(password))) {
    await audit(req, { action: 'auth.login_failed', entity: 'User', entityId: user._id, status: 'failure', description: 'Bad password' });
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (user.isBlocked) throw ApiError.forbidden('This account has been blocked. Please contact support.');
  if (!user.isActive) throw ApiError.forbidden('This account is deactivated.');

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const accessToken = issueSession(res, user);
  await audit(req, { action: 'auth.login', entity: 'User', entityId: user._id, description: 'Signed in' });

  res.json({ success: true, message: `Welcome back, ${user.name.split(' ')[0]}!`, data: authPayload(user, accessToken) });
});

/** POST /api/auth/refresh */
const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.ph_refresh || req.body?.refreshToken;
  if (!token) throw ApiError.unauthorized('No refresh token provided');
  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearRefreshCookie(res);
    throw ApiError.unauthorized('Refresh session expired. Please sign in again.');
  }
  const user = await User.findById(payload.sub);
  if (!user || user.isBlocked || !user.isActive) throw ApiError.unauthorized('Account unavailable');
  const accessToken = issueSession(res, user);
  res.json({ success: true, data: authPayload(user, accessToken) });
});

/** POST /api/auth/logout */
const logout = asyncHandler(async (req, res) => {
  clearRefreshCookie(res);
  if (req.user) await audit(req, { action: 'auth.logout', entity: 'User', entityId: req.user._id, description: 'Signed out' });
  res.json({ success: true, message: 'Signed out successfully' });
});

/** GET /api/auth/me */
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user.toSafeJSON(), integrations: env.integrations } });
});

/** GET /api/auth/verify-email?token= */
const verifyEmail = asyncHandler(async (req, res) => {
  const hashed = crypto.createHash('sha256').update(req.query.token || req.body.token).digest('hex');
  const user = await User.findOne({
    emailVerificationToken: hashed,
    emailVerificationExpires: { $gt: new Date() },
  }).select('+emailVerificationToken +emailVerificationExpires');
  if (!user) throw ApiError.badRequest('This verification link is invalid or has expired');
  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save({ validateBeforeSave: false });
  await audit(req, { action: 'auth.email_verified', entity: 'User', entityId: user._id, description: 'Email verified' });
  res.json({ success: true, message: 'Email verified successfully. You can now use your account.' });
});

/** POST /api/auth/resend-verification */
const resendVerification = asyncHandler(async (req, res) => {
  if (req.user.isEmailVerified) return res.json({ success: true, message: 'Email is already verified' });
  const raw = req.user.createEmailToken();
  await req.user.save({ validateBeforeSave: false });
  const url = await sendVerificationEmail(req.user, raw);
  res.json({
    success: true,
    message: 'Verification email sent',
    ...(env.isProd ? {} : { data: { devVerificationUrl: url } }),
  });
});

const RESET_OTP_MAX_ATTEMPTS = 5;

const findResetUser = (email) =>
  User.findOne({ email }).select('+passwordResetOtp +passwordResetExpires +passwordResetAttempts');

const hashResetOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

const clearResetOtp = (user) => {
  user.passwordResetOtp = undefined;
  user.passwordResetExpires = undefined;
  user.passwordResetAttempts = 0;
};

const assertValidResetOtp = async (user, otp) => {
  if (!user?.passwordResetOtp || !user.passwordResetExpires) {
    throw ApiError.badRequest('This code is invalid. Request a new one.');
  }
  if (user.passwordResetExpires.getTime() <= Date.now()) {
    clearResetOtp(user);
    await user.save({ validateBeforeSave: false });
    throw ApiError.badRequest('This code has expired. Request a new one.');
  }
  if (user.passwordResetAttempts >= RESET_OTP_MAX_ATTEMPTS) {
    throw ApiError.tooMany('Too many incorrect attempts. Request a new code.');
  }

  const expected = Buffer.from(user.passwordResetOtp, 'hex');
  const actual = Buffer.from(hashResetOtp(otp), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    user.passwordResetAttempts += 1;
    await user.save({ validateBeforeSave: false });
    const remaining = RESET_OTP_MAX_ATTEMPTS - user.passwordResetAttempts;
    throw ApiError.badRequest(
      remaining > 0 ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.` : 'Too many incorrect attempts. Request a new code.'
    );
  }
  return user;
};

/** POST /api/auth/forgot-password */
const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const otp = user.createPasswordResetOtp();
    await user.save({ validateBeforeSave: false });
    try {
      await sendPasswordResetOtp(user, otp);
    } catch (err) {
      // Never reveal whether an account exists or why email failed.
      logger.error(`[password-reset] Email delivery failed for ${user.email}: ${err.message}`);
    }
    await audit(req, { action: 'auth.password_reset_requested', entity: 'User', entityId: user._id, description: 'OTP requested' });
  }
  res.json({
    success: true,
    message: 'If an account exists for that email, a 6-digit reset code has been sent. It expires in 10 minutes.',
  });
});

/** POST /api/auth/verify-reset-otp */
const verifyResetOtp = asyncHandler(async (req, res) => {
  const user = await findResetUser(req.body.email);
  await assertValidResetOtp(user, req.body.otp);
  await audit(req, { action: 'auth.password_reset_otp_verified', entity: 'User', entityId: user._id, description: 'Reset code verified' });
  res.json({ success: true, message: 'Code verified.' });
});

/** POST /api/auth/reset-password */
const resetPassword = asyncHandler(async (req, res) => {
  const user = await findResetUser(req.body.email);
  await assertValidResetOtp(user, req.body.otp);
  user.password = req.body.password;
  clearResetOtp(user);
  user.isEmailVerified = true;
  await user.save();
  await audit(req, { action: 'auth.password_reset', entity: 'User', entityId: user._id, description: 'Password reset completed' });
  clearRefreshCookie(res);
  res.json({ success: true, message: 'Password updated. Please sign in with your new password.' });
});

/** PATCH /api/auth/change-password */
const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  user.password = req.body.newPassword;
  await user.save();
  await audit(req, { action: 'auth.password_changed', entity: 'User', entityId: user._id, description: 'Password changed' });
  res.json({ success: true, message: 'Password updated successfully' });
});

/** PATCH /api/auth/profile */
const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ['name', 'phone', 'bio', 'avatar', 'company', 'licenseNumber', 'experienceYears', 'staffSkills', 'address', 'preferences'];
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) req.user[key] = req.body[key];
  });
  await req.user.save();
  await audit(req, { action: 'user.profile_updated', entity: 'User', entityId: req.user._id, description: 'Profile updated' });
  res.json({ success: true, message: 'Profile updated', data: { user: req.user.toSafeJSON() } });
});

/** POST /api/auth/avatar (multipart) */
const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Please choose an image');
  const { uploadBuffer } = require('../services/storage');
  const result = await uploadBuffer(req.file.buffer, { folder: 'avatars', filename: req.file.originalname });
  req.user.avatar = result.url;
  await req.user.save();
  res.json({ success: true, message: 'Profile photo updated', data: { avatar: result.url } });
});

/** GET /api/auth/integrations – public capabilities for UI fallbacks */
const integrations = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      email: env.integrations.email,
      cloudinary: env.integrations.cloudinary,
      razorpay: env.integrations.razorpay,
      ai: env.integrations.ai,
      maps: env.integrations.maps,
      paymentMode: env.integrations.razorpay ? 'razorpay' : 'unavailable',
      environment: env.nodeEnv,
    },
  });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
  updateProfile,
  uploadAvatar,
  integrations,
};
