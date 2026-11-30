'use strict';

const QRCode = require('qrcode');
const env = require('../config/env');

/** Generate a QR code data-URL that links to the public property page. */
async function propertyQR(property) {
  const url = `${env.clientUrl}/properties/${property.slug || property._id}`;
  return QRCode.toDataURL(url, {
    width: 512,
    margin: 2,
    color: { dark: '#0b1220', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}

module.exports = { propertyQR };
