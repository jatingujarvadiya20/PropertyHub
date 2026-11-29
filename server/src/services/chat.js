'use strict';

const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const ApiError = require('../utils/ApiError');
const { emitToUser, notifyUser } = require('../utils/notify');

function participantId(participant) {
  return String(participant?.user?._id || participant?.user || '');
}

function isParticipant(conversation, userId) {
  return conversation.participants.some((p) => participantId(p) === String(userId));
}

async function sendMessage({ conversationId, senderId, text, attachments = [] }) {
  const conversation = await Conversation.findById(conversationId).populate('participants.user', 'name avatar role');
  if (!conversation) throw ApiError.notFound('Conversation not found');
  if (!isParticipant(conversation, senderId)) throw ApiError.forbidden('You are not part of this conversation');

  const message = await Message.create({
    conversation: conversation._id,
    sender: senderId,
    text: String(text).slice(0, 4000),
    attachments,
    readBy: [senderId],
  });

  conversation.lastMessage = String(text).slice(0, 140);
  conversation.lastMessageAt = new Date();
  conversation.lastSender = senderId;
  conversation.participants.forEach((p) => {
    if (String(p.user._id) !== String(senderId)) p.unread = (p.unread || 0) + 1;
  });
  await conversation.save();

  const populated = await message.populate('sender', 'name avatar role');

  const io = require('../utils/notify').getIO();
  if (io) io.to(`conversation:${conversation._id}`).emit('message:new', { message: populated, conversationId: conversation._id });

  const senderName = populated.sender?.name || 'Someone';
  await Promise.all(
    conversation.participants
      .filter((p) => String(p.user._id) !== String(senderId))
      .map((p) =>
        notifyUser(p.user._id, {
          type: 'message',
          title: `New message from ${senderName}`,
          message: conversation.lastMessage,
          link: `/dashboard/messages?conversation=${conversation._id}`,
          meta: { conversationId: conversation._id },
        })
      )
  );

  return { message: populated, conversation };
}

async function markRead(conversationId, userId) {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound('Conversation not found');
  if (!isParticipant(conversation, userId)) throw ApiError.forbidden('You are not part of this conversation');
  const participant = conversation.participants.find((p) => participantId(p) === String(userId));
  if (participant) participant.unread = 0;
  participant.lastReadAt = new Date();
  await conversation.save();
  await Message.updateMany({ conversation: conversationId, readBy: { $ne: userId } }, { $addToSet: { readBy: userId } });
  return conversation;
}

module.exports = { sendMessage, markRead, isParticipant };
