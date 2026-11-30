'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/notification.controller');
const { protect } = require('../middleware/auth');

const router = Router();
router.use(protect);
router.get('/', ctrl.list);
router.get('/unread-count', ctrl.unreadCount);
router.patch('/read-all', ctrl.markAllRead);
router.delete('/clear-read', ctrl.clearRead);
router.patch('/:id/read', ctrl.markRead);
router.delete('/:id', ctrl.remove);

module.exports = router;
