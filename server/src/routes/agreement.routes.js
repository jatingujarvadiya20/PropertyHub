'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/agreement.controller');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(protect);
router.post('/', authorize('owner', 'superadmin'), validate({ body: s.agreementCreate }), ctrl.create);
router.get('/', authorize('owner', 'agent', 'customer', 'superadmin'), ctrl.list);
router.get('/:id', ctrl.getOne);
router.patch('/:id', authorize('owner', 'superadmin'), ctrl.update);
router.post('/:id/sign', validate({ body: s.signAgreement }), ctrl.sign);
router.post('/:id/reject', ctrl.reject);
router.post('/:id/terminate', authorize('owner', 'superadmin'), ctrl.terminate);
router.get('/:id/pdf', ctrl.downloadPdf);

module.exports = router;
