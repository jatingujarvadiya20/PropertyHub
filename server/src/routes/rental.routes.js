'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/rental.controller');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(protect);
router.get('/', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.list);
router.get('/my', authorize('customer'), ctrl.myRental);
router.post('/', authorize('owner', 'superadmin'), ctrl.create);
router.get('/:id', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.getOne);
router.patch('/:id', authorize('owner', 'superadmin'), ctrl.update);
router.post('/:id/terminate', authorize('owner', 'superadmin'), ctrl.terminate);
router.get('/:id/cancellation-quote', authorize('customer'), ctrl.cancellationQuote);
router.post('/:id/cancel', authorize('customer'), validate({ body: s.rentalCancel }), ctrl.cancelByCustomer);
router.post('/:id/release-deposit', authorize('customer'), ctrl.releaseDepositAfterCancellation);
router.post('/:id/renew', authorize('owner', 'superadmin'), ctrl.renew);
router.post('/:id/refund-deposit', authorize('owner', 'superadmin'), ctrl.refundDeposit);
router.get('/:id/schedule', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.schedule);
router.get('/:id/receipts', authorize('customer', 'owner', 'agent', 'superadmin'), ctrl.receipts);

module.exports = router;
