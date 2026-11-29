'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/review.controller');
const { protect, optionalAuth, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.get('/property/:propertyId', ctrl.byProperty);
router.use(protect);
router.post('/', validate({ body: s.reviewCreate }), ctrl.create);
router.get('/mine', ctrl.mine);
router.get('/admin/list', authorize('superadmin'), ctrl.adminList);
router.patch('/:id/moderate', authorize('superadmin'), ctrl.moderate);

module.exports = router;
