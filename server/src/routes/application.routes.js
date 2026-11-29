'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/application.controller');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(protect);
router.post('/', authorize('customer'), validate({ body: s.applicationCreate }), ctrl.create);
router.get('/', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.list);
router.get('/:id', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.getOne);
router.patch('/:id/review', authorize('owner', 'agent', 'superadmin'), ctrl.review);
router.post('/:id/withdraw', authorize('customer'), ctrl.withdraw);

module.exports = router;
