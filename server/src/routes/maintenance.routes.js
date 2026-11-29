'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/maintenance.controller');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(protect);
router.post('/', authorize('customer', 'owner', 'superadmin'), validate({ body: s.maintenanceCreate }), ctrl.create);
router.get('/', authorize('customer', 'owner', 'agent', 'staff', 'superadmin'), ctrl.list);
router.get('/staff/list', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.staffList);
router.get('/:id', ctrl.getOne);
router.patch('/:id/assign', authorize('owner', 'superadmin'), ctrl.assign);
router.patch('/:id/status', authorize('owner', 'staff', 'superadmin'), ctrl.updateStatus);
router.patch('/:id/approve', authorize('owner', 'superadmin'), ctrl.approveWork);
router.post('/:id/feedback', authorize('customer'), ctrl.feedback);

module.exports = router;
