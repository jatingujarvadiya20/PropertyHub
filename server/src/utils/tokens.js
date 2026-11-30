'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, name: user.name, email: user.email },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessExpires, issuer: 'propertyhub' }
  );
}

function signRefreshToken(user, tokenVersion = 0) {
  return jwt.sign({ sub: String(user._id), tv: tokenVersion }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpires,
    issuer: 'propertyhub',
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.accessSecret, { issuer: 'propertyhub' });
}

function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwt.refreshSecret, { issuer: 'propertyhub' });
}

const refreshCookieOptions = () => {
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    path: '/api/auth',
    maxAge,
  };
};

function setRefreshCookie(res, token) {
  res.cookie('ph_refresh', token, refreshCookieOptions());
}

function clearRefreshCookie(res) {
  res.clearCookie('ph_refresh', { ...refreshCookieOptions(), maxAge: 0 });
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
};
