'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { imageUpload } = require('../middleware/upload');
const s = require('../validators/schemas');

const router = Router();

router.post('/register', authLimiter, validate({ body: s.register }), ctrl.register);
router.post('/login', authLimiter, validate({ body: s.login }), ctrl.login);
router.post('/refresh', ctrl.refresh);
router.post('/logout', protect, ctrl.logout);
router.get('/me', protect, ctrl.me);
router.get('/integrations', ctrl.integrations);
router.get('/verify-email', ctrl.verifyEmail);
router.post('/verify-email', validate({ body: s.verifyEmail }), ctrl.verifyEmail);
router.post('/resend-verification', protect, authLimiter, ctrl.resendVerification);
router.post('/forgot-password', authLimiter, validate({ body: s.forgotPassword }), ctrl.forgotPassword);
router.post('/verify-reset-otp', authLimiter, validate({ body: s.resetOtp }), ctrl.verifyResetOtp);
router.post('/reset-password', authLimiter, validate({ body: s.resetPassword }), ctrl.resetPassword);
router.patch('/change-password', protect, validate({ body: s.changePassword }), ctrl.changePassword);
router.patch('/profile', protect, validate({ body: s.updateProfile }), ctrl.updateProfile);
router.post('/avatar', protect, imageUpload.single('avatar'), ctrl.uploadAvatar);

module.exports = router;
