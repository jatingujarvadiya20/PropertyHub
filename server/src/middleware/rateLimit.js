'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const base = {
  windowMs: env.rateLimit.windowMinutes * 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ success: false, message: 'Too many requests. Please slow down and try again shortly.' });
  },
};

const globalLimiter = rateLimit({ ...base, max: env.rateLimit.max });
const authLimiter = rateLimit({
  ...base,
  max: env.rateLimit.authMax,
  skipSuccessfulRequests: true,
  handler: (req, res) => {
    res.status(429).json({ success: false, message: 'Too many authentication attempts. Try again in a few minutes.' });
  },
});
const writeLimiter = rateLimit({ ...base, max: Math.max(120, Math.floor(env.rateLimit.max / 2)) });
const aiLimiter = rateLimit({ ...base, max: 60 });

module.exports = { globalLimiter, authLimiter, writeLimiter, aiLimiter };
