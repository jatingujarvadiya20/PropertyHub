'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/appointment.controller');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(protect);
router.post('/', authorize('customer'), validate({ body: s.appointmentCreate }), ctrl.create);
router.get('/', ctrl.list);
router.patch('/:id/status', ctrl.updateStatus);
router.patch('/:id/reschedule', ctrl.reschedule);
router.delete('/:id', authorize('superadmin'), ctrl.remove);

module.exports = router;
