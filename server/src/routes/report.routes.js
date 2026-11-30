'use strict';

const { Router } = require('express');
const { report } = require('../controllers/report.controller');
const { protect, authorize } = require('../middleware/auth');

const router = Router();
router.use(protect, authorize('owner', 'agent', 'superadmin'));
router.get('/:type', report);

module.exports = router;
