'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/conversation.controller');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(protect);
router.get('/', ctrl.list);
router.get('/unread-count', ctrl.unreadCount);
router.post('/', validate({ body: s.conversationStart }), ctrl.start);
router.get('/:id/messages', ctrl.messages);
router.post('/:id/messages', validate({ body: s.messageCreate.pick({ text: true, attachments: true }) }), ctrl.send);
router.patch('/:id/read', ctrl.read);

module.exports = router;
