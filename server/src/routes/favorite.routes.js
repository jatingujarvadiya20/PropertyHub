'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/favorite.controller');
const { protect, authorize } = require('../middleware/auth');

const router = Router();
router.use(protect, authorize('customer', 'owner', 'agent', 'superadmin'));
router.get('/', ctrl.list);
router.get('/ids', ctrl.ids);
router.post('/:propertyId', ctrl.toggle);
router.delete('/:propertyId', ctrl.remove);

module.exports = router;
