'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/user.controller');
const { protect, authorize } = require('../middleware/auth');

const router = Router();
router.use(protect);

router.get('/directory/agents', authorize('owner', 'agent', 'superadmin'), ctrl.agents);
router.get('/directory/customers', authorize('owner', 'agent', 'superadmin'), ctrl.customers);
router.get('/directory/owners', authorize('agent', 'superadmin'), ctrl.owners);
router.get('/directory/staff', authorize('owner', 'agent', 'superadmin'), ctrl.staff);
router.get('/directory/all', authorize('superadmin'), ctrl.allForMessages);
// Any signed-in member can look up a recipient by mobile number before messaging.
router.get('/directory/search', ctrl.searchByPhone);

router.use(authorize('superadmin'));
router.get('/', ctrl.list);
router.post('/staff', ctrl.createStaff);
router.get('/:id', ctrl.getOne);
router.patch('/:id', ctrl.update);
router.patch('/:id/approve', ctrl.approve);
router.patch('/:id/reject', ctrl.reject);
router.patch('/:id/block', ctrl.block);
router.delete('/:id', ctrl.remove);

module.exports = router;
