'use strict';

/* Idempotent data migrations for the five-role, real-payment model.
 * These are safe to run on every boot. Internal `tenant` relationship fields
 * on rentals/agreements/maintenance/payments are deliberately untouched. */

const User = require('../models/User');
const Payment = require('../models/Payment');
const Transaction = require('../models/Transaction');
const SystemSetting = require('../models/SystemSetting');
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

async function runMigrations() {
  const migratedUsers = await User.updateMany({ role: 'tenant' }, { $set: { role: 'customer' } });
  const sandboxPayments = await Payment.updateMany(
    { $or: [{ gateway: 'sandbox' }, { method: 'sandbox' }] },
    {
      $set: { gateway: 'manual', method: 'upi', platformFee: 0, verifiedAt: new Date() },
      $unset: { razorpay: '' },
    }
  );
  const zeroFees = await Payment.updateMany({ platformFee: { $gt: 0 } }, { $set: { platformFee: 0 } });
  const removedPlatformLedger = await Transaction.deleteMany({ type: 'commission', 'metadata.platformCommission': { $ne: false } });
  const removedFeeSetting = await SystemSetting.deleteOne({ key: 'platform.feePercent' });
  const auditRoles = await AuditLog.updateMany({ actorRole: 'tenant' }, { $set: { actorRole: 'customer' } });

  if (
    migratedUsers.modifiedCount || sandboxPayments.modifiedCount || zeroFees.modifiedCount ||
    removedPlatformLedger.deletedCount || removedFeeSetting.deletedCount || auditRoles.modifiedCount
  ) {
    logger.info(
      `Migrations → tenant users:${migratedUsers.modifiedCount}, sandbox records:${sandboxPayments.modifiedCount}, ` +
      `fees zeroed:${zeroFees.modifiedCount}, platform ledger removed:${removedPlatformLedger.deletedCount}, audit roles:${auditRoles.modifiedCount}`
    );
  }
  return {
    tenantUsersMigrated: migratedUsers.modifiedCount,
    sandboxPaymentsMigrated: sandboxPayments.modifiedCount,
    platformFeesZeroed: zeroFees.modifiedCount,
    platformLedgerRemoved: removedPlatformLedger.deletedCount,
    feeSettingRemoved: removedFeeSetting.deletedCount,
    auditRolesMigrated: auditRoles.modifiedCount,
  };
}

module.exports = { runMigrations };
