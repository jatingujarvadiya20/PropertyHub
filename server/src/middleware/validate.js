'use strict';

const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

/**
 * Validate request segments with a Zod schema.
 * Usage: validate({ body: schema, query: schema, params: schema })
 */
const validate = (schemas) => (req, res, next) => {
  try {
    for (const key of ['params', 'query', 'body']) {
      if (schemas[key]) {
        const parsed = schemas[key].parse(req[key]);
        if (key === 'query') {
          // Express 5 exposes a read-only query getter; store validated copy separately.
          req.validatedQuery = parsed;
          try { req.query = parsed; } catch { /* ignore */ }
        } else {
          req[key] = parsed;
        }
      }
    }
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(new ApiError(422, details[0]?.message || 'Validation failed', details));
    }
    next(err);
  }
};

module.exports = validate;
