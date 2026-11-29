'use strict';

const Document = require('../models/Document');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { uploadBuffer } = require('../services/storage');

/** POST /api/uploads/images (multipart, field: images) */
const images = asyncHandler(async (req, res) => {
  const files = req.files || (req.file ? [req.file] : []);
  if (!files.length) throw ApiError.badRequest('No files uploaded');
  const data = [];
  for (const file of files) {
    const result = await uploadBuffer(file.buffer, { folder: req.body.folder || 'properties', filename: file.originalname });
    data.push({ url: result.url, publicId: result.publicId, name: file.originalname, size: file.size, mimeType: file.mimetype });
  }
  res.status(201).json({ success: true, message: `${data.length} file(s) uploaded`, data });
});

/** POST /api/uploads/document (multipart, field: file) */
const document = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No file uploaded');
  const result = await uploadBuffer(req.file.buffer, { folder: 'documents', filename: req.file.originalname });
  const doc = await Document.create({
    owner: req.user._id,
    name: req.body.name || req.file.originalname,
    type: req.body.type || 'other',
    url: result.url,
    publicId: result.publicId,
    mimeType: req.file.mimetype,
    size: req.file.size,
    relatedModel: req.body.relatedModel || undefined,
    relatedId: req.body.relatedId || undefined,
  });
  res.status(201).json({ success: true, message: 'Document uploaded', data: doc });
});

/** GET /api/uploads/documents */
const myDocuments = asyncHandler(async (req, res) => {
  const data = await Document.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, data });
});

/** DELETE /api/uploads/documents/:id */
const deleteDocument = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, owner: req.user._id });
  if (!doc) throw ApiError.notFound('Document not found');
  await require('../services/storage').deleteFile(doc.publicId);
  await doc.deleteOne();
  res.json({ success: true, message: 'Document deleted' });
});

/** POST /api/uploads/video (multipart, field: video) */
const video = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No video uploaded');
  const result = await uploadBuffer(req.file.buffer, { folder: 'videos', resourceType: 'video', filename: req.file.originalname });
  res.status(201).json({ success: true, message: 'Video uploaded', data: { url: result.url, publicId: result.publicId } });
});

module.exports = { images, document, myDocuments, deleteDocument, video };
