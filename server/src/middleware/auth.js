'use strict';

const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');
const { asyncHandler } = require('../utils/helpers');

const extractToken = (req) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return null;
};

const protect = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized('Please sign in to continue');
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    throw ApiError.unauthorized(err.name === 'TokenExpiredError' ? 'Session expired. Please sign in again.' : 'Invalid authentication token');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  if (user.isBlocked) throw ApiError.forbidden('Your account has been blocked. Contact support.');
  if (!user.isActive) throw ApiError.forbidden('Your account is deactivated.');
  req.user = user;
  req.token = token;
  next();
});

const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub);
    if (user && !user.isBlocked && user.isActive) req.user = user;
  } catch {
    /* ignore invalid optional token */
  }
  next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) {
    return next(ApiError.forbidden(`This area is restricted to: ${roles.map((r) => r.replace('superadmin', 'super admin')).join(', ')}`));
  }
  next();
};

/** Owner/agent accounts must be approved by an administrator for business actions. */
const requireApproved = (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (User.APPROVAL_ROLES.includes(req.user.role) && req.user.approvalStatus !== 'approved') {
    return next(ApiError.forbidden('Your professional account is awaiting administrator approval.'));
  }
  next();
};

const isAdmin = (req) => req.user?.role === 'superadmin';

module.exports = { protect, optionalAuth, authorize, requireApproved, isAdmin, extractToken };
