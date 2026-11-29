'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/pg.controller');
const { optionalAuth } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimit');

const router = Router();
router.get('/filters', ctrl.filters);
router.get('/', optionalAuth, ctrl.search);
router.post('/ai-search', aiLimiter, optionalAuth, ctrl.aiSearch);

module.exports = router;
