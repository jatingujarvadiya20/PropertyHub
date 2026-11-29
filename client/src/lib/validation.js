/* Shared form validation helpers.
 *
 * The dashboard uses plain controlled forms while public pages use
 * react-hook-form. These helpers work with both so required fields behave
 * consistently instead of relying on cosmetic asterisks alone.
 */

export const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

export const toNumber = (value) => (isBlank(value) ? NaN : Number(value));

export const isPositiveNumber = (value) => Number.isFinite(toNumber(value)) && toNumber(value) > 0;

export const isNonNegativeNumber = (value) => Number.isFinite(toNumber(value)) && toNumber(value) >= 0;

export function parseDate(value) {
  if (isBlank(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isFutureDate(value, { allowToday = false } = {}) {
  const date = parseDate(value);
  if (!date) return false;
  const now = new Date();
  if (allowToday) {
    date.setHours(23, 59, 59, 999);
    return date >= now;
  }
  return date > now;
}

export function isAfterDate(value, other) {
  const date = parseDate(value);
  const otherDate = parseDate(other);
  if (!date || !otherDate) return false;
  return date > otherDate;
}

/** react-hook-form rules: non-empty text (including whitespace-only values). */
export const requiredRule = (message = 'This field is required') => ({
  required: message,
  validate: (value) => !isBlank(value) || message,
});

/** react-hook-form rules: numeric value with optional range checks. */
export const numberRule = ({ label = 'Value', min, max, integer = false, message } = {}) => ({
  validate: (value) => {
    if (isBlank(value)) return message || `${label} is required`;
    const number = Number(value);
    if (!Number.isFinite(number)) return message || `${label} must be a number`;
    if (integer && !Number.isInteger(number)) return message || `${label} must be a whole number`;
    if (min !== undefined && number < min) return message || `${label} must be at least ${min}`;
    if (max !== undefined && number > max) return message || `${label} must be ${max} or less`;
    return true;
  },
});

/** react-hook-form rules: valid email address. */
export const emailRule = (message = 'Enter a valid email address') => ({
  required: 'Email is required',
  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message },
});

/** react-hook-form rules: required date with optional future/after checks. */
export const dateRule = ({ label = 'Date', future = false, allowToday = false, after, message } = {}) => ({
  required: message || `${label} is required`,
  validate: (value) => {
    if (isBlank(value)) return message || `${label} is required`;
    if (future && !isFutureDate(value, { allowToday })) return message || `Choose a future ${label.toLowerCase()}`;
    if (after && !isAfterDate(value, after)) return message || `${label} must be after the start date`;
    return true;
  },
});

/** Validate controlled forms. Rules may be functions or required/validate objects. */
export function validateFields(values, rules) {
  const errors = {};
  Object.entries(rules).forEach(([field, rule]) => {
    const value = values[field];
    let message = null;
    if (typeof rule === 'function') {
      message = rule(value, values);
    } else {
      if (rule.required && isBlank(value)) {
        message = typeof rule.required === 'string' ? rule.required : `${rule.label || field} is required`;
      } else if (rule.validate) {
        message = rule.validate(value, values);
      }
    }
    if (message) errors[field] = message;
  });
  return errors;
}

export const firstError = (errors) => Object.values(errors || {}).find(Boolean) || '';
