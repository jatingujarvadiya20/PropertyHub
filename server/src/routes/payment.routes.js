'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/payment.controller');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.get('/config', ctrl.config);
router.use(protect);

// Static finance routes must be registered before /:id.
router.get('/purchases', ctrl.listPurchases);
router.post('/purchases', authorize('owner', 'agent', 'superadmin'), validate({ body: s.purchaseCreate }), ctrl.createPurchase);
router.get('/purchases/:id', ctrl.getPurchase);
router.post('/purchases/:id/installments', authorize('owner', 'superadmin'), validate({ body: s.purchaseInstallment }), ctrl.addInstallment);

router.get('/payouts', ctrl.listPayouts);
router.post('/payouts', validate({ body: s.payoutCreate }), ctrl.requestPayout);
router.post('/payouts/:id/approve', authorize('superadmin'), validate({ body: s.payoutApprove }), ctrl.approvePayout);

router.get('/disputes', ctrl.listDisputes);
router.post('/:id/dispute', validate({ body: s.paymentDispute }), ctrl.openDispute);
router.post('/:id/dispute/resolve', authorize('superadmin'), validate({ body: s.disputeResolution }), ctrl.resolveDispute);

router.post('/order', validate({ body: s.paymentOrder }), ctrl.createOrder);
router.post('/verify', validate({ body: s.paymentVerify }), ctrl.verify);
router.post('/payment-link', authorize('superadmin'), validate({ body: s.paymentLinkSend }), ctrl.sendPaymentLink);
router.post('/manual', authorize('owner', 'superadmin'), validate({ body: s.manualPayment }), ctrl.manual);
router.get('/', ctrl.list);
router.get('/:id', ctrl.getOne);
router.get('/:id/receipt', ctrl.receipt);
router.get('/:id/invoice', ctrl.invoice);
router.post('/:id/refund', authorize('owner', 'staff', 'superadmin'), ctrl.refund);

module.exports = router;
