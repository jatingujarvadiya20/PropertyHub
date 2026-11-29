'use strict';

const env = require('../config/env');

let cloudinary = null;
if (env.integrations.cloudinary) {
  cloudinary = require('cloudinary').v2;
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ensureDir = (dir) => fs.mkdirSync(dir, { recursive: true });

/**
 * Upload a buffer to Cloudinary when configured, otherwise to local disk.
 * @returns {{url:string, publicId:string, provider:'cloudinary'|'local'}}
 */
async function uploadBuffer(buffer, { folder = 'properties', resourceType = 'image', filename = 'file' } = {}) {
  if (cloudinary) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `propertyhub/${folder}`, resource_type: resourceType },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      stream.end(buffer);
    });
    return { url: result.secure_url, publicId: result.public_id, provider: 'cloudinary' };
  }

  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, '');
  const dir = path.join(env.uploadDir, safeFolder);
  ensureDir(dir);
  const ext = path.extname(filename) || (resourceType === 'video' ? '.mp4' : '.jpg');
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(dir, name), buffer);
  return {
    url: `${env.serverUrl}/uploads/${safeFolder}/${name}`,
    publicId: `local:${safeFolder}/${name}`,
    provider: 'local',
  };
}

async function deleteFile(publicId) {
  if (!publicId) return;
  if (publicId.startsWith('local:')) {
    const rel = publicId.replace('local:', '');
    const full = path.join(env.uploadDir, rel);
    if (full.startsWith(env.uploadDir) && fs.existsSync(full)) fs.unlinkSync(full);
    return;
  }
  if (cloudinary) await cloudinary.uploader.destroy(publicId);
}

module.exports = { uploadBuffer, deleteFile, isCloudinary: Boolean(cloudinary) };
