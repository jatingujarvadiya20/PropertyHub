'use strict';

const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

const year = () => new Date().getFullYear();
const compactDate = () => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
};

module.exports = {
  randomCode,
  propertyId: () => `PH-${randomCode(6)}`,
  rentalCode: () => `RNT-${year()}-${randomCode(5)}`,
  agreementNumber: () => `AGR-${year()}-${randomCode(5)}`,
  receiptNumber: () => `RCPT-${compactDate()}-${randomCode(5)}`,
  purchaseCode: () => `PUR-${year()}-${randomCode(5)}`,
  payoutCode: () => `PAY-${year()}-${randomCode(5)}`,
  ticketId: () => `MNT-${randomCode(6)}`,
  applicationNumber: () => `APP-${year()}-${randomCode(5)}`,
  transactionCode: () => `TXN-${Date.now().toString(36).toUpperCase()}-${randomCode(3)}`,
  conversationCode: () => `CNV-${randomCode(8)}`,
};
