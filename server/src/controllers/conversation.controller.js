'use strict';

const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');
const chatService = require('../services/chat');

// Keep the contact's identity (name, role and phone) visible in saved conversations.
const USER_FIELDS = 'name avatar role email phone company';

/** GET /api/conversations */
const list = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({ 'participants.user': req.user._id, isArchived: false })
    .sort({ lastMessageAt: -1 })
    .populate('participants.user', USER_FIELDS)
    .populate('property', 'title slug images propertyId address.city')
    .populate('lastSender', 'name');
  const data = conversations.map((c) => {
    const obj = c.toObject();
    const me = obj.participants.find((p) => String(p.user?._id) === String(req.user._id));
    return {
      ...obj,
      unread: me?.unread || 0,
      otherUser: obj.participants.find((p) => String(p.user?._id) !== String(req.user._id))?.user || null,
    };
  });
  res.json({ success: true, data, meta: { unread: data.reduce((s, c) => s + c.unread, 0) } });
});

/** GET /api/conversations/unread-count */
const unreadCount = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({ 'participants.user': req.user._id, isArchived: false }).select('participants');
  const total = conversations.reduce((sum, c) => {
    const me = c.participants.find((p) => String(p.user) === String(req.user._id));
    return sum + (me?.unread || 0);
  }, 0);
  res.json({ success: true, data: { unread: total } });
});

/** POST /api/conversations */
const start = asyncHandler(async (req, res) => {
  const { userId, propertyId, subject } = req.body;
  if (String(userId) === String(req.user._id)) throw ApiError.badRequest('You cannot start a conversation with yourself');
  const other = await User.findById(userId).select('name avatar role phone company');
  if (!other) throw ApiError.notFound('User not found');
  if (other.isBlocked) throw ApiError.badRequest('This user is unavailable');

  let conversation = await Conversation.findOne({
    participants: { $all: [{ $elemMatch: { user: req.user._id } }, { $elemMatch: { user: other._id } }] },
    ...(propertyId ? { property: propertyId } : {}),
  });
  if (!conversation) {
    conversation = await Conversation.create({
      participants: [{ user: req.user._id }, { user: other._id }],
      property: propertyId || undefined,
      subject: subject || `Conversation with ${other.name}`,
    });
  }
  const populated = await Conversation.findById(conversation._id)
    .populate('participants.user', USER_FIELDS)
    .populate('property', 'title slug images propertyId address.city');
  const obj = populated.toObject();
  obj.otherUser = obj.participants.find((p) => String(p.user?._id) !== String(req.user._id))?.user || null;
  res.status(201).json({ success: true, message: 'Conversation ready', data: obj });
});

/** GET /api/conversations/:id/messages */
const messages = asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.id);
  if (!conversation) throw ApiError.notFound('Conversation not found');
  if (!chatService.isParticipant(conversation, req.user._id)) throw ApiError.forbidden('Not part of this conversation');
  const { page, limit, skip } = getPagination(req.query, { limit: 50 });
  const [data, total] = await Promise.all([
    Message.find({ conversation: conversation._id }).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('sender', 'name avatar role'),
    Message.countDocuments({ conversation: conversation._id }),
  ]);
  res.json({ success: true, data: data.reverse(), meta: paginationMeta(total, page, limit) });
});

/** POST /api/conversations/:id/messages */
const send = asyncHandler(async (req, res) => {
  const result = await chatService.sendMessage({
    conversationId: req.params.id,
    senderId: req.user._id,
    text: req.body.text,
    attachments: req.body.attachments || [],
  });
  res.status(201).json({ success: true, data: result.message });
});

/** PATCH /api/conversations/:id/read */
const read = asyncHandler(async (req, res) => {
  const conversation = await chatService.markRead(req.params.id, req.user._id);
  res.json({ success: true, message: 'Marked as read', data: { conversationId: conversation._id } });
});

module.exports = { list, unreadCount, start, messages, send, read };
