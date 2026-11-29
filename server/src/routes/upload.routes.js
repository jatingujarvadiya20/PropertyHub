'use strict';

const { Router } = require('express');
const ctrl = require('../controllers/upload.controller');
const { protect } = require('../middleware/auth');
const { imageUpload, documentUpload, videoUpload } = require('../middleware/upload');

const router = Router();
router.use(protect);
router.post('/images', imageUpload.array('images', 10), ctrl.images);
router.post('/document', documentUpload.single('file'), ctrl.document);
router.post('/video', videoUpload.single('video'), ctrl.video);
router.get('/documents', ctrl.myDocuments);
router.delete('/documents/:id', ctrl.deleteDocument);

module.exports = router;
