'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/admin.controller');
const { protect, authorize } = require('../middleware/auth');

const router = Router();
router.get('/settings/public', ctrl.publicSettings);
router.use(protect, authorize('superadmin'));
router.get('/settings', ctrl.getSettings);
router.put('/settings', ctrl.updateSettings);
router.get('/payment-settings', ctrl.paymentSettings);
router.get('/audit-logs', ctrl.auditLogs);

module.exports = router;
