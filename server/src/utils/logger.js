'use strict';

const util = require('util');

const levels = { error: 0, warn: 1, info: 2, debug: 3 };
const current = levels[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === 'production' ? 1 : 2);

function write(level, args) {
  if (levels[level] > current) return;
  const stamp = new Date().toISOString();
  const msg = util.format(...args);
  const line = `${stamp} [${level.toUpperCase()}] ${msg}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

module.exports = {
  error: (...a) => write('error', a),
  warn: (...a) => write('warn', a),
  info: (...a) => write('info', a),
  debug: (...a) => write('debug', a),
};
