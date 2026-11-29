'use strict';

/* Global maintenance gate for API requests.
 *
 * The client already hides the marketplace behind a full-screen notice, but
 * direct API calls must be closed too. Super Admins keep full access so they
 * can sign in after the site is closed and turn maintenance off. */

const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { optionalAuth } = require('./auth');
const siteSettings = require('../services/siteSettings');

// Only the routes needed to read the closure notice and authenticate an
// administrator stay reachable for everyone else.
const PUBLIC_WHITELIST = new Set([
  'GET /api/health',
  'GET /api/config/maps',
  'GET /api/admin/settings/public',
  'POST /api/auth/login',
  'POST /api/auth/refresh',
  'POST /api/auth/forgot-password',
  'POST /api/auth/verify-reset-otp',
  'POST /api/auth/reset-password',
  'GET /api/auth/verify-email',
  'POST /api/auth/verify-email',
  'GET /api/auth/me',
  'POST /api/auth/logout',
]);

const gate = asyncHandler(async (req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();

  const state = await siteSettings.syncExpired();
  if (!state.active) return next();

  if (req.user?.role === 'superadmin') return next();

  const route = `${req.method} ${req.path.replace(/\/+$/, '') || '/'}`;
  if (PUBLIC_WHITELIST.has(route)) return next();

  const err = new ApiError(
    503,
    'The site is temporarily closed for scheduled maintenance. Please try again after the maintenance window.'
  );
  err.details = { maintenance: state };
  return next(err);
});

// optionalAuth attaches req.user when a valid access token is supplied.
module.exports = [optionalAuth, gate];
