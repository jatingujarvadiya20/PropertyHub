'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/property.controller');
const { protect, optionalAuth, authorize, requireApproved } = require('../middleware/auth');
const { imageUpload } = require('../middleware/upload');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();

router.get('/', optionalAuth, ctrl.list);
router.get('/highlights', ctrl.highlights);
router.get('/map', ctrl.mapMarkers);
router.get('/mine', protect, authorize('owner', 'agent', 'superadmin'), ctrl.mine);
router.get('/lease-options', protect, authorize('owner', 'agent', 'superadmin'), ctrl.leaseOptions);
router.get('/stats/owner', protect, authorize('owner', 'superadmin'), ctrl.ownerStats);
router.get('/google/status', protect, authorize('superadmin'), ctrl.googleImportStatus);
router.patch('/google/toggle', protect, authorize('superadmin'), validate({ body: s.googleImportToggle }), ctrl.googleImportToggle);
router.post('/google/import', protect, authorize('superadmin'), validate({ body: s.googleImport }), ctrl.importGoogle);
router.get('/:idOrSlug', optionalAuth, ctrl.getOne);
router.get('/:id/qr', ctrl.qr);

router.post('/', protect, authorize('owner', 'agent', 'superadmin'), requireApproved, validate({ body: s.propertyBody }), ctrl.create);
router.put('/:id', protect, authorize('owner', 'agent', 'superadmin'), requireApproved, validate({ body: s.propertyBody.partial() }), ctrl.update);
router.patch('/:id/status', protect, authorize('owner', 'agent', 'superadmin'), ctrl.submitForReview);
router.patch('/:id/availability', protect, authorize('owner', 'agent', 'superadmin'), ctrl.setAvailability);
router.patch('/:id/approve', protect, authorize('superadmin'), ctrl.approve);
router.patch('/:id/reject', protect, authorize('superadmin'), ctrl.reject);
router.delete('/:id', protect, authorize('owner', 'agent', 'superadmin'), ctrl.remove);
router.post('/:id/images', protect, authorize('owner', 'agent', 'superadmin'), imageUpload.array('images', 10), ctrl.uploadImages);
router.delete('/:id/images/:imageId', protect, authorize('owner', 'agent', 'superadmin'), ctrl.removeImage);

module.exports = router;
