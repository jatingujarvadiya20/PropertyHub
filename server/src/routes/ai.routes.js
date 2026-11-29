'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/ai.controller');
const { protect, optionalAuth } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimit');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(aiLimiter);
router.post('/search', optionalAuth, ctrl.search);
router.post('/chat', optionalAuth, validate({ body: s.aiChat }), ctrl.chat);
router.get('/recommendations', protect, ctrl.recommendations);
router.post('/estimate-rent', optionalAuth, validate({ body: s.estimateRent }), ctrl.estimateRent);
router.post('/compare', optionalAuth, ctrl.compare);
router.get('/budget', optionalAuth, ctrl.budget);

module.exports = router;
