'use strict';

const Notification = require('../models/Notification');
const logger = require('./logger');

let ioRef = null;

function setIO(io) {
  ioRef = io;
}

function getIO() {
  return ioRef;
}

function emitToUser(userId, event, payload) {
  if (!ioRef) return;
  ioRef.to(`user:${String(userId)}`).emit(event, payload);
}

function emitToRoom(room, event, payload) {
  if (!ioRef) return;
  ioRef.to(room).emit(event, payload);
}

/** Tell public pages that listing, lease or rating counts may have changed. */
function emitStatsUpdated(reason = 'updated') {
  emitToRoom('public', 'stats:updated', { reason, at: new Date().toISOString() });
}

/**
 * Persist a notification then push it in real time.
 */
async function notifyUser(userId, { type = 'system', title, message, link, meta, priority = 'normal' }) {
  try {
    const notification = await Notification.create({ user: userId, type, title, message, link, meta, priority });
    emitToUser(userId, 'notification:new', notification);
    return notification;
  } catch (err) {
    logger.error('notifyUser failed', err.message);
    return null;
  }
}

async function notifyMany(userIds, payload) {
  return Promise.all([...new Set(userIds.map(String))].map((id) => notifyUser(id, payload)));
}

module.exports = { setIO, getIO, emitToUser, emitToRoom, emitStatsUpdated, notifyUser, notifyMany };
