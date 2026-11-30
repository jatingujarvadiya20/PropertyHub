'use strict';

const { Server } = require('socket.io');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const logger = require('../utils/logger');
const { setIO } = require('../utils/notify');
const chatService = require('./chat');

function initSocket(httpServer, corsOrigin) {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigin, credentials: true },
    pingTimeout: 30000,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      // Public pages connect without a token to receive harmless stats updates.
      if (!token) {
        socket.user = null;
        return next();
      }
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub).select('name avatar role isBlocked isActive');
      if (!user || user.isBlocked || !user.isActive) return next(new Error('Account unavailable'));
      socket.user = { id: String(user._id), name: user.name, role: user.role, avatar: user.avatar };
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('public');
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      socket.join(`role:${socket.user.role}`);
    }
    logger.debug(`socket connected ${socket.id} (${socket.user?.role || 'guest'})`);
    socket.emit('connected', { user: socket.user || null });

    socket.on('conversation:join', async (conversationId) => {
      if (!socket.user) return;
      try {
        const convo = await Conversation.findById(conversationId);
        if (convo && convo.participants.some((p) => String(p.user) === socket.user.id)) {
          socket.join(`conversation:${conversationId}`);
          socket.emit('conversation:joined', { conversationId });
        }
      } catch (err) {
        logger.warn('conversation join failed', err.message);
      }
    });

    socket.on('message:send', async (payload, ack) => {
      if (!socket.user) {
        if (typeof ack === 'function') ack({ success: false, message: 'Authentication required' });
        return;
      }
      try {
        const { conversationId, text } = payload || {};
        if (!conversationId || !text?.trim()) return;
        const result = await chatService.sendMessage({ conversationId, senderId: socket.user.id, text });
        if (typeof ack === 'function') ack({ success: true, message: result.message });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, message: err.message });
      }
    });

    socket.on('typing:start', (payload) => {
      if (!socket.user || !payload?.conversationId) return;
      const { conversationId } = payload;
      socket.to(`conversation:${conversationId}`).emit('typing:start', { conversationId, user: socket.user });
    });
    socket.on('typing:stop', (payload) => {
      if (!socket.user || !payload?.conversationId) return;
      const { conversationId } = payload;
      socket.to(`conversation:${conversationId}`).emit('typing:stop', { conversationId, user: socket.user });
    });

    socket.on('conversation:read', async (payload) => {
      if (!socket.user || !payload?.conversationId) return;
      const { conversationId } = payload;
      try {
        await chatService.markRead(conversationId, socket.user.id);
        socket.to(`conversation:${conversationId}`).emit('conversation:read', { conversationId, userId: socket.user.id });
      } catch { /* ignore */ }
    });

    socket.on('disconnect', () => logger.debug(`socket disconnected ${socket.id}`));
  });

  setIO(io);
  return io;
}

module.exports = { initSocket };
