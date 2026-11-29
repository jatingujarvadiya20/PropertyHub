'use strict';

const mongoose = require('mongoose');
const User = require('../models/User');
const Property = require('../models/Property');
const Rental = require('../models/Rental');
const RentalAgreement = require('../models/RentalAgreement');
const RentalApplication = require('../models/RentalApplication');
const Payment = require('../models/Payment');
const Transaction = require('../models/Transaction');
const Payout = require('../models/Payout');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Inquiry = require('../models/Inquiry');
const Appointment = require('../models/Appointment');
const Favorite = require('../models/Favorite');
const { asyncHandler } = require('../utils/helpers');
const { applyOverdueStatus } = require('../utils/rent');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthKeys(n = 12) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTHS[d.getMonth()], year: d.getFullYear() };
  });
}

function seriesFrom(items, n = 12, valueKey = 'total') {
  const keys = monthKeys(n);
  const map = new Map(items.map((i) => [i._id, i[valueKey] || 0]));
  return keys.map((k) => ({ month: k.label, year: k.year, key: k.key, value: Math.round(map.get(k.key) || 0) }));
}

async function adminDashboard() {
  const start12 = new Date();
  start12.setMonth(start12.getMonth() - 11);
  start12.setDate(1);
  start12.setHours(0, 0, 0, 0);

  const [
    totalUsers, usersByRole, totalProperties, propertiesByStatus, propertiesByType,
    activeRentals, totalRentals, revenueAgg, payoutAgg, refundAgg,
    openMaintenance, pendingUsers, pendingProperties, pendingReviews,
    monthlyRevenue, monthlyPayouts, byCity, recentPayments, recentUsers, recentAudit,
  ] = await Promise.all([
    User.countDocuments({ isSystem: { $ne: true } }),
    User.aggregate([{ $match: { isSystem: { $ne: true } } }, { $group: { _id: '$role', count: { $sum: 1 } } }]),
    Property.countDocuments({ status: { $ne: 'archived' } }),
    Property.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Property.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    Rental.countDocuments({ status: { $in: ['active', 'ending'] } }),
    Rental.countDocuments({}),
    Payment.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Payout.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Transaction.aggregate([{ $match: { type: 'refund', status: 'completed' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    MaintenanceRequest.countDocuments({ status: { $in: ['pending', 'assigned', 'in_progress'] } }),
    User.countDocuments({ approvalStatus: 'pending', isSystem: { $ne: true } }),
    Property.countDocuments({ status: 'pending' }),
    require('../models/Review').countDocuments({ status: 'pending' }),
    Payment.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: start12 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Payout.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: start12 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, total: { $sum: '$amount' } } },
      { $sort: { _id: 1 } },
    ]),
    Property.aggregate([
      { $match: { status: 'approved' } },
      { $group: { _id: '$address.city', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
    Payment.find({ status: 'paid' }).sort({ paidAt: -1 }).limit(6).populate('user', 'name avatar').populate('property', 'title'),
    User.find({ isSystem: { $ne: true } }).sort({ createdAt: -1 }).limit(6).select('name email role approvalStatus createdAt avatar'),
    require('../models/AuditLog').find({}).sort({ createdAt: -1 }).limit(8).populate('actor', 'name role'),
  ]);

  const approved = propertiesByStatus.find((p) => p._id === 'approved')?.count || 0;
  return {
    cards: {
      totalUsers,
      owners: usersByRole.find((r) => r._id === 'owner')?.count || 0,
      customers: usersByRole.find((r) => r._id === 'customer')?.count || 0,
      agents: usersByRole.find((r) => r._id === 'agent')?.count || 0,
      totalProperties,
      approvedProperties: approved,
      activeRentals,
      totalRentals,
      revenue: revenueAgg[0]?.total || 0,
      payouts: payoutAgg[0]?.total || 0,
      refunds: refundAgg[0]?.total || 0,
      openMaintenance,
      pendingUsers,
      pendingProperties,
      pendingReviews,
      occupancyRate: totalProperties ? Math.round(((activeRentals || 0) / Math.max(1, approved)) * 100) : 0,
    },
    charts: {
      revenue: seriesFrom(monthlyRevenue, 12),
      payouts: seriesFrom(monthlyPayouts, 12),
      usersByRole: usersByRole.map((r) => ({ name: r._id, value: r.count })),
      propertiesByStatus: propertiesByStatus.map((r) => ({ name: r._id, value: r.count })),
      propertiesByType: propertiesByType.map((r) => ({ name: r._id, value: r.count })),
      propertiesByCity: byCity.map((r) => ({ name: r._id, value: r.count })),
    },
    recent: { payments: recentPayments, users: recentUsers, audit: recentAudit },
    alerts: [
      ...(pendingUsers ? [{ type: 'approval', text: `${pendingUsers} professional account(s) awaiting approval`, link: '/dashboard/users?approval=pending' }] : []),
      ...(pendingProperties ? [{ type: 'property', text: `${pendingProperties} listing(s) awaiting moderation`, link: '/dashboard/approvals' }] : []),
      ...(openMaintenance ? [{ type: 'maintenance', text: `${openMaintenance} open maintenance request(s)`, link: '/dashboard/maintenance' }] : []),
      ...(pendingReviews ? [{ type: 'review', text: `${pendingReviews} review(s) to moderate`, link: '/dashboard/reviews' }] : []),
    ],
  };
}

async function ownerDashboard(user) {
  const properties = await Property.find({ owner: user._id, status: { $ne: 'archived' } }).select('_id title images availability rent price status');
  const propertyIds = properties.map((p) => p._id);
  const rentals = await Rental.find({ owner: user._id, status: { $in: ['active', 'ending'] } }).populate('tenant', 'name avatar email').populate('property', 'title images address.city');
  let outstanding = 0;
  let changed = false;
  rentals.forEach((r) => {
    if (applyOverdueStatus(r)) changed = true;
    outstanding += r.outstanding || 0;
  });
  if (changed) await Promise.all(rentals.map((r) => r.save()));

  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [paymentsYear, paymentsMonth, monthly, openMaintenance, pendingInquiries, upcomingAppointments, expiring, applications, recentPayments] = await Promise.all([
    Payment.aggregate([{ $match: { status: 'paid', rental: { $in: rentals.map((r) => r._id) } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Payment.aggregate([{ $match: { status: 'paid', paidAt: { $gte: monthStart }, rental: { $in: rentals.map((r) => r._id) } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Payment.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: new Date(new Date().setMonth(new Date().getMonth() - 5, 1)) }, rental: { $in: rentals.map((r) => r._id) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, total: { $sum: '$amount' } } },
    ]),
    MaintenanceRequest.countDocuments({ owner: user._id, status: { $in: ['pending', 'assigned', 'in_progress'] } }),
    Inquiry.countDocuments({ owner: user._id, status: 'new' }),
    Appointment.countDocuments({ owner: user._id, status: { $in: ['pending', 'confirmed'] }, scheduledAt: { $gte: new Date() } }),
    Rental.find({ owner: user._id, status: 'active', endDate: { $lte: new Date(Date.now() + 60 * 86400000) } }).populate('tenant', 'name').populate('property', 'title'),
    RentalApplication.find({ owner: user._id, status: { $in: ['submitted', 'under_review'] } }).countDocuments(),
    Payment.find({ status: 'paid', rental: { $in: rentals.map((r) => r._id) } }).sort({ paidAt: -1 }).limit(6).populate('user', 'name').populate('property', 'title'),
  ]);

  const occupied = properties.filter((p) => p.availability === 'occupied').length;
  const monthlyRentRoll = rentals.reduce((s, r) => s + r.rentAmount, 0);
  return {
    cards: {
      totalProperties: properties.length,
      occupied,
      vacant: properties.filter((p) => p.availability === 'available').length,
      activeRentals: rentals.length,
      monthlyRentRoll,
      outstanding,
      incomeYear: paymentsYear[0]?.total || 0,
      incomeMonth: paymentsMonth[0]?.total || 0,
      openMaintenance,
      pendingInquiries,
      upcomingAppointments,
      pendingApplications: applications,
      occupancyRate: properties.length ? Math.round((occupied / properties.length) * 100) : 0,
    },
    charts: {
      income: seriesFrom(monthly, 6),
      portfolio: [
        { name: 'Occupied', value: occupied },
        { name: 'Vacant', value: Math.max(0, properties.filter((p) => p.availability === 'available').length) },
        { name: 'Other', value: Math.max(0, properties.length - occupied - properties.filter((p) => p.availability === 'available').length) },
      ],
    },
    recent: { rentals, payments: recentPayments, expiring },
  };
}

async function agentDashboard(user) {
  const properties = await Property.find({ agent: user._id, status: { $ne: 'archived' } }).select('_id title images availability rent price status');
  const propertyIds = properties.map((p) => p._id);
  const leads = await Inquiry.find({ $or: [{ assignedTo: user._id }, { property: { $in: propertyIds } }] }).select('status');
  const start6 = new Date(new Date().setMonth(new Date().getMonth() - 5, 1));
  const [appointments, applications, activeRentals, monthlyLeads, recentLeads, recentAppointments] = await Promise.all([
    Appointment.countDocuments({ agent: user._id, status: { $in: ['pending', 'confirmed'] }, scheduledAt: { $gte: new Date() } }),
    RentalApplication.countDocuments({ agent: user._id, status: { $in: ['submitted', 'under_review'] } }),
    Rental.find({ agent: user._id, status: { $in: ['active', 'ending'] } }).populate('property', 'title').populate('tenant', 'name'),
    Inquiry.aggregate([
      { $match: { assignedTo: user._id, createdAt: { $gte: start6 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, total: { $sum: 1 } } },
    ]),
    Inquiry.find({ $or: [{ assignedTo: user._id }, { property: { $in: propertyIds } }] }).sort({ createdAt: -1 }).limit(6).populate('property', 'title').populate('user', 'name email'),
    Appointment.find({ agent: user._id, scheduledAt: { $gte: new Date() } }).sort({ scheduledAt: 1 }).limit(5).populate('property', 'title address.city').populate('user', 'name phone'),
  ]);
  const purchases = await require('../models/Purchase').find({ agent: user._id, status: { $ne: 'cancelled' } }).select('brokerageAmount');
  const expectedBrokerage = purchases.reduce((s, p) => s + (p.brokerageAmount || 0), 0);
  return {
    cards: {
      assignedProperties: properties.length,
      totalLeads: leads.length,
      newLeads: leads.filter((l) => l.status === 'new').length,
      qualifiedLeads: leads.filter((l) => ['qualified', 'converted'].includes(l.status)).length,
      conversions: leads.filter((l) => l.status === 'converted').length,
      appointments,
      applications,
      activeRentals: activeRentals.length,
      agreedBrokerage: expectedBrokerage,
      conversionRate: leads.length ? Math.round((leads.filter((l) => l.status === 'converted').length / leads.length) * 100) : 0,
    },
    charts: { leads: seriesFrom(monthlyLeads, 6) },
    recent: { leads: recentLeads, appointments: recentAppointments, rentals: activeRentals, properties },
  };
}

async function customerFinanceData(user) {
  const rental = await Rental.findOne({ tenant: user._id, status: { $in: ['active', 'ending'] } })
    .sort({ createdAt: -1 })
    .populate('property', 'title images address propertyId slug')
    .populate('owner', 'name email phone avatar')
    .populate('agreement');
  let nextDue = null;
  let outstanding = 0;
  if (rental) {
    applyOverdueStatus(rental);
    await rental.save();
    outstanding = rental.outstanding || 0;
    nextDue = rental.paymentSchedule.filter((i) => ['pending', 'overdue', 'partial'].includes(i.status)).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0] || null;
  }
  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const start6 = new Date(new Date().setMonth(new Date().getMonth() - 5, 1));
  const [payments, paidYear, maintenanceOpen, recentPayments, monthly, unreadNotifications, appointments] = await Promise.all([
    Payment.find({ user: user._id }).sort({ createdAt: -1 }).limit(8),
    Payment.aggregate([{ $match: { user: user._id, status: 'paid', paidAt: { $gte: yearStart } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    MaintenanceRequest.countDocuments({ tenant: user._id, status: { $in: ['pending', 'assigned', 'in_progress'] } }),
    Payment.find({ user: user._id, status: 'paid' }).sort({ paidAt: -1 }).limit(6),
    Payment.aggregate([
      { $match: { user: user._id, status: 'paid', paidAt: { $gte: start6 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, total: { $sum: '$amount' } } },
    ]),
    require('../models/Notification').countDocuments({ user: user._id, read: false }),
    Appointment.find({ user: user._id, scheduledAt: { $gte: new Date() }, status: { $in: ['pending', 'confirmed'] } }).sort({ scheduledAt: 1 }).limit(3).populate('property', 'title'),
  ]);
  return {
    cards: {
      hasLease: Boolean(rental),
      outstanding,
      paidYear: paidYear[0]?.total || 0,
      maintenanceOpen,
      unreadNotifications,
      upcomingVisits: appointments.length,
      agreementStatus: rental?.agreement?.status || 'none',
      nextDueDate: nextDue?.dueDate || null,
      nextDueAmount: nextDue ? nextDue.amount + (nextDue.lateFee || 0) - (nextDue.paidAmount || 0) : 0,
    },
    charts: { payments: seriesFrom(monthly, 6) },
    recent: { rental, payments: recentPayments, allPayments: payments, appointments },
  };
}

async function customerDashboard(user) {
  const [finance, favorites, applications, inquiries, appointments, recentApplications, upcoming] = await Promise.all([
    customerFinanceData(user),
    Favorite.countDocuments({ user: user._id }),
    RentalApplication.countDocuments({ applicant: user._id }),
    Inquiry.countDocuments({ user: user._id }),
    Appointment.countDocuments({ user: user._id, status: { $in: ['pending', 'confirmed'] } }),
    RentalApplication.find({ applicant: user._id }).sort({ createdAt: -1 }).limit(4).populate('property', 'title images address.city rent'),
    Appointment.find({ user: user._id, scheduledAt: { $gte: new Date() } }).sort({ scheduledAt: 1 }).limit(4).populate('property', 'title address.city images'),
  ]);
  const favoritesList = await Favorite.find({ user: user._id }).sort({ createdAt: -1 }).limit(4).populate('property', 'title images address.city rent price category slug');
  const purchases = await require('../models/Purchase').find({ buyer: user._id }).sort({ createdAt: -1 }).limit(5)
    .populate('property', 'title propertyId address');
  return {
    cards: {
      ...finance.cards,
      favorites,
      applications,
      inquiries,
      appointments,
      approvedApplications: await RentalApplication.countDocuments({ applicant: user._id, status: 'approved' }),
      purchaseOutstanding: purchases.reduce((s, p) => s + p.remainingAmount, 0),
      purchaseCount: purchases.length,
    },
    charts: finance.charts,
    recent: {
      ...finance.recent,
      applications: recentApplications,
      appointments: upcoming,
      purchases,
      favorites: favoritesList.filter((f) => f.property),
    },
  };
}

async function staffDashboard(user) {
  const startMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [assigned, inProgress, completed, completedMonth, urgent, ratings, workOrders, payoutsPending, payoutsPaid, maintenancePayments, payoutList] = await Promise.all([
    MaintenanceRequest.countDocuments({ assignedTo: user._id, status: { $in: ['assigned', 'in_progress'] } }),
    MaintenanceRequest.countDocuments({ assignedTo: user._id, status: 'in_progress' }),
    MaintenanceRequest.countDocuments({ assignedTo: user._id, status: 'completed' }),
    MaintenanceRequest.countDocuments({ assignedTo: user._id, status: 'completed', completedAt: { $gte: startMonth } }),
    MaintenanceRequest.countDocuments({ assignedTo: user._id, priority: 'urgent', status: { $in: ['assigned', 'in_progress'] } }),
    MaintenanceRequest.aggregate([{ $match: { assignedTo: new mongoose.Types.ObjectId(String(user._id)), rating: { $exists: true } } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    MaintenanceRequest.find({ assignedTo: user._id }).sort({ status: 1, deadline: 1, createdAt: -1 }).limit(10).populate('property', 'title address images').populate('tenant', 'name phone'),
    Payout.countDocuments({ recipient: user._id, status: { $in: ['pending', 'approved', 'processing'] } }),
    Payout.countDocuments({ recipient: user._id, status: 'paid' }),
    Payment.find({ recipient: user._id }).sort({ createdAt: -1 }).limit(5).populate('property', 'title'),
    Payout.find({ recipient: user._id }).sort({ createdAt: -1 }).limit(5),
  ]);
  return {
    cards: {
      assigned,
      inProgress,
      completed,
      completedMonth,
      urgent,
      rating: ratings[0] ? Math.round(ratings[0].avg * 10) / 10 : 0,
      ratingCount: ratings[0]?.count || 0,
      payoutsPending,
      payoutsPaid,
      maintenancePaymentCount: maintenancePayments.length,
    },
    charts: {
      workload: [
        { name: 'Assigned', value: await MaintenanceRequest.countDocuments({ assignedTo: user._id, status: 'assigned' }) },
        { name: 'In progress', value: inProgress },
        { name: 'Completed', value: completed },
      ],
    },
    recent: { workOrders, payouts: payoutList, payments: maintenancePayments },
  };
}

/** GET /api/dashboard */
const getDashboard = asyncHandler(async (req, res) => {
  const role = req.user.role;
  let data;
  if (role === 'superadmin') data = await adminDashboard();
  else if (role === 'owner') data = await ownerDashboard(req.user);
  else if (role === 'agent') data = await agentDashboard(req.user);
  else if (role === 'staff') data = await staffDashboard(req.user);
  else data = await customerDashboard(req.user);
  res.json({ success: true, data: { role, ...data, generatedAt: new Date() } });
});

module.exports = { getDashboard, seriesFrom, monthKeys };
