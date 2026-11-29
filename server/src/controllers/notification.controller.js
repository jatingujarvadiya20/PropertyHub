'use strict';

const Notification = require('../models/Notification');
const { asyncHandler, getPagination, paginationMeta } = require('../utils/helpers');

/** GET /api/notifications */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 30 });
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.read = false;
  if (req.query.type) filter.type = req.query.type;
  const [data, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ success: true, data, meta: { ...paginationMeta(total, page, limit), unread } });
});

/** GET /api/notifications/unread-count */
const unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ user: req.user._id, read: false });
  res.json({ success: true, data: { unread: count } });
});

/** PATCH /api/notifications/:id/read */
const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { read: true },
    { new: true }
  );
  if (!notification) return res.status(404).json({ success: false, message: 'Notification not found' });
  res.json({ success: true, data: notification });
});

/** PATCH /api/notifications/read-all */
const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ success: true, message: `${result.modifiedCount} notification(s) marked read`, data: { modified: result.modifiedCount } });
});

/** DELETE /api/notifications/:id */
const remove = asyncHandler(async (req, res) => {
  await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  res.json({ success: true, message: 'Notification deleted' });
});

/** DELETE /api/notifications/clear-read */
const clearRead = asyncHandler(async (req, res) => {
  const result = await Notification.deleteMany({ user: req.user._id, read: true });
  res.json({ success: true, message: `${result.deletedCount} notification(s) cleared` });
});

module.exports = { list, unreadCount, markRead, markAllRead, remove, clearRead };
