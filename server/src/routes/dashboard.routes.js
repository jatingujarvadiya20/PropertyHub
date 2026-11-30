'use strict';

const { Router } = require('express');
const { protect } = require('../middleware/auth');
const { getDashboard } = require('../controllers/dashboard.controller');

const router = Router();
router.get('/', protect, getDashboard);

module.exports = router;
