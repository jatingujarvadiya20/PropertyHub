'use strict';

const multer = require('multer');
const ApiError = require('../utils/ApiError');

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

const makeUploader = (allowed, maxBytes, maxFiles = 10) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: maxFiles },
    fileFilter: (req, file, cb) => {
      if (!allowed.includes(file.mimetype)) {
        return cb(ApiError.badRequest(`Unsupported file type: ${file.mimetype}. Allowed: ${allowed.join(', ')}`));
      }
      cb(null, true);
    },
  });

const imageUpload = makeUploader(IMAGE_TYPES, 10 * 1024 * 1024, 10);
const documentUpload = makeUploader(DOC_TYPES, 15 * 1024 * 1024, 5);
const videoUpload = makeUploader(VIDEO_TYPES, 60 * 1024 * 1024, 2);
const mediaUpload = makeUploader([...IMAGE_TYPES, ...VIDEO_TYPES], 60 * 1024 * 1024, 6);

module.exports = { imageUpload, documentUpload, videoUpload, mediaUpload, IMAGE_TYPES, DOC_TYPES, VIDEO_TYPES };
