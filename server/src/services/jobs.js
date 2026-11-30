'use strict';

const Rental = require('../models/Rental');
const User = require('../models/User');
const Payment = require('../models/Payment');
const Property = require('../models/Property');
const { applyOverdueStatus } = require('../utils/rent');
const { notifyUser } = require('../utils/notify');
const { sendRentReminderEmail } = require('../utils/mailer');
const logger = require('../utils/logger');

/**
 * Daily rent automation:
 *  - flag overdue instalments and apply configured late fees
 *  - send one reminder 3 days before a due date
 *  - notify once when an instalment becomes overdue
 *  - warn both parties about leases expiring within 30 days
 */
async function runRentAutomation() {
  const now = new Date();
  const rentals = await Rental.find({ status: { $in: ['active', 'ending'] } })
    .populate('tenant', 'name email preferences')
    .populate('owner', 'name email')
    .populate('property', 'title');

  let reminders = 0;
  let overdue = 0;
  let expiry = 0;

  for (const rental of rentals) {
    let changed = applyOverdueStatus(rental, now);
    const tenant = rental.tenant;
    const propertyTitle = rental.property?.title || 'your rental';

    for (const item of rental.paymentSchedule) {
      if (['paid', 'waived'].includes(item.status)) continue;
      const due = new Date(item.dueDate);
      const daysToDue = (due.getTime() - now.getTime()) / 86400000;

      if (item.status === 'overdue' && !item.overdueNotifiedAt) {
        item.overdueNotifiedAt = now;
        changed = true;
        overdue += 1;
        await notifyUser(tenant?._id || rental.tenant, {
          type: 'rent_due',
          title: 'Rent payment overdue',
          message: `Your rent for ${propertyTitle} is overdue. A late fee of ₹${Number(item.lateFee || 0).toLocaleString('en-IN')} may apply.`,
          link: '/dashboard/payments',
          priority: 'high',
        });
        if (rental.owner) {
          await notifyUser(rental.owner._id || rental.owner, {
            type: 'rent_due',
            title: 'Customer rent overdue',
            message: `${tenant?.name || 'A customer'} is overdue on rent for ${propertyTitle}.`,
            link: `/dashboard/rentals/${rental._id}`,
          });
        }
      }

      if (item.status === 'pending' && daysToDue >= 0 && daysToDue <= 3 && !item.reminderSentAt) {
        item.reminderSentAt = now;
        changed = true;
        reminders += 1;
        await notifyUser(tenant?._id || rental.tenant, {
          type: 'rent_due',
          title: 'Upcoming rent payment',
          message: `₹${Number(item.amount).toLocaleString('en-IN')} for ${propertyTitle} is due on ${due.toLocaleDateString('en-IN')}.`,
          link: '/dashboard/payments',
        });
        if (tenant?.email && tenant.preferences?.emailNotifications !== false) {
          try {
            await sendRentReminderEmail(tenant, { propertyTitle, amount: item.amount, dueDate: item.dueDate });
          } catch (err) {
            logger.warn('Rent reminder email failed', err.message);
          }
        }
      }
    }

    if (rental.endDate && !rental.expiryNotifiedAt) {
      const daysToEnd = (new Date(rental.endDate).getTime() - now.getTime()) / 86400000;
      if (daysToEnd >= 0 && daysToEnd <= 30) {
        rental.expiryNotifiedAt = now;
        changed = true;
        expiry += 1;
        await notifyUser(rental.owner?._id || rental.owner, {
          type: 'agreement',
          title: 'Lease expiring soon',
          message: `The lease for ${propertyTitle} ends on ${new Date(rental.endDate).toDateString()}. Consider renewal.`,
          link: `/dashboard/rentals/${rental._id}`,
        });
        await notifyUser(tenant?._id || rental.tenant, {
          type: 'agreement',
          title: 'Your lease is ending',
          message: `Your lease for ${propertyTitle} ends on ${new Date(rental.endDate).toDateString()}.`,
          link: '/dashboard/rentals',
        });
      }
    }

    if (changed) await rental.save();
  }

  // Expire leases that have fully ended.
  const ended = await Rental.updateMany(
    { status: { $in: ['active', 'ending'] }, endDate: { $lt: now } },
    { $set: { status: 'ended' } }
  );
  if (ended.modifiedCount) {
    const finished = await Rental.find({ status: 'ended', endDate: { $gte: new Date(now.getTime() - 86400000) } });
    for (const r of finished) {
      await Property.findByIdAndUpdate(r.property, { availability: 'available' });
    }
  }

  logger.info(`Rent automation: ${reminders} reminder(s), ${overdue} overdue notice(s), ${expiry} expiry warning(s)`);
  return { reminders, overdue, expiry, rentals: rentals.length };
}

/** Manual trigger used by admin tooling / smoke tests. */
async function runForRental(rentalId) {
  const rental = await Rental.findById(rentalId).populate('tenant owner property');
  if (!rental) return null;
  const changed = applyOverdueStatus(rental);
  if (changed) await rental.save();
  return rental;
}

module.exports = { runRentAutomation, runForRental };
