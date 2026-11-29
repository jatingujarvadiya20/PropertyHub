'use strict';

/** Build the monthly rent schedule for a lease. */
function buildRentSchedule({ startDate, endDate, monthlyRent, dueDay = 5 }) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const items = [];
  let cursor = new Date(start.getFullYear(), start.getMonth(), Math.min(dueDay, 28));
  if (cursor < start) cursor = new Date(start.getFullYear(), start.getMonth() + 1, Math.min(dueDay, 28));

  let guard = 0;
  while (cursor <= end && guard < 600) {
    items.push({
      period: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
      dueDate: new Date(cursor),
      amount: monthlyRent,
      status: 'pending',
      lateFee: 0,
      paidAmount: 0,
    });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, Math.min(dueDay, 28));
    guard += 1;
  }
  return items;
}

function computeLateFee(item, lateFeeConfig, asOf = new Date()) {
  if (!item || ['paid', 'waived'].includes(item.status)) return 0;
  const { graceDays = 5, penaltyType = 'percent', amount = 2, maxLateFee = 5000 } = lateFeeConfig || {};
  const due = new Date(item.dueDate);
  const overdueMs = asOf.getTime() - due.getTime() - graceDays * 86400000;
  if (overdueMs <= 0) return 0;
  const overdueDays = Math.ceil(overdueMs / 86400000);
  let fee = penaltyType === 'fixed' ? amount : Math.round((item.amount * amount) / 100);
  // Scale percent penalties per overdue month, capped.
  if (penaltyType === 'percent') {
    const monthsLate = Math.max(1, Math.ceil(overdueDays / 30));
    fee = Math.min(maxLateFee, Math.round((item.amount * amount * monthsLate) / 100));
  }
  return Math.min(maxLateFee, fee);
}

/** Mark pending schedule items as overdue and apply configured penalties. */
function applyOverdueStatus(rental, asOf = new Date()) {
  // Closing a lease freezes dues. Without this guard, a cancelled lease would
  // keep accruing late fees on every read and the customer could never settle.
  if (['terminated', 'ended'].includes(rental.status) || rental.cancellation?.finalizedAt) return false;
  let changed = false;
  for (const item of rental.paymentSchedule || []) {
    if (['paid', 'waived'].includes(item.status)) continue;
    const due = new Date(item.dueDate);
    if (due < asOf) {
      if (item.status !== 'overdue') {
        item.status = 'overdue';
        changed = true;
      }
      const fee = computeLateFee(item, rental.lateFeeConfig, asOf);
      if (fee !== item.lateFee) {
        item.lateFee = fee;
        changed = true;
      }
    }
  }
  return changed;
}

function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

module.exports = { buildRentSchedule, computeLateFee, applyOverdueStatus, monthKey, startOfMonth, addMonths };
