'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/inquiry.controller');
const { protect, optionalAuth, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.post('/', optionalAuth, validate({ body: s.inquiryCreate }), ctrl.create);
router.use(protect);
router.get('/agents/list', authorize('owner', 'superadmin'), ctrl.agents);
router.get('/', ctrl.list);
router.get('/:id', ctrl.getOne);
router.patch('/:id/status', authorize('owner', 'agent', 'superadmin'), ctrl.updateStatus);
router.post('/:id/respond', authorize('owner', 'agent', 'superadmin'), ctrl.respond);
router.patch('/:id/assign', authorize('owner', 'superadmin'), ctrl.assign);

module.exports = router;
