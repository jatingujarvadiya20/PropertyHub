'use strict';

const { sanitizeObject } = require('../utils/helpers');

/**
 * Defence-in-depth against operator injection and prototype pollution.
 * Express 5 query objects are read-only, so we only mutate body and params.
 */
function sanitize(req, res, next) {
  if (req.body && typeof req.body === 'object') req.body = sanitizeObject(req.body);
  if (req.params && typeof req.params === 'object') req.params = sanitizeObject(req.params);
  if (req.query && typeof req.query === 'object') {
    const clean = sanitizeObject(req.query);
    try { req.query = clean; } catch { req.validatedQuery = clean; }
  }
  next();
}

module.exports = sanitize;
