'use strict';

const Payment = require('../models/Payment');
const Property = require('../models/Property');
const Rental = require('../models/Rental');
const User = require('../models/User');
const Inquiry = require('../models/Inquiry');
const Appointment = require('../models/Appointment');
const Transaction = require('../models/Transaction');
const Payout = require('../models/Payout');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/helpers');
const { generateReportPDF } = require('../services/pdf');

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN') : '—');
const money = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

function dateRange(req) {
  const to = req.query.to ? new Date(new Date(req.query.to).setHours(23, 59, 59, 999)) : new Date();
  const from = req.query.from ? new Date(req.query.from) : new Date(new Date().setMonth(new Date().getMonth() - 11, 1));
  return { from, to };
}

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCSV(columns, rows) {
  const head = columns.map((c) => csvEscape(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => csvEscape(r[c.key])).join(',')).join('\n');
  return `${head}\n${body}`;
}

async function scopeFilters(user) {
  if (user.role === 'superadmin') return {};
  if (user.role === 'owner') return { owner: user._id };
  if (user.role === 'agent') return { agent: user._id };
  throw ApiError.forbidden('Reports are available to owners, agents and admins');
}

async function buildReport(type, req) {
  const { from, to } = dateRange(req);
  const scope = await scopeFilters(req.user);

  if (type === 'income') {
    const propertyFilter = { ...scope };
    const properties = await Property.find(propertyFilter).select('_id title address.city');
    const propIds = properties.map((p) => p._id);
    const payments = await Payment.find({
      status: 'paid',
      property: { $in: propIds },
      paidAt: { $gte: from, $lte: to },
    })
      .sort({ paidAt: -1 })
      .populate('user payer recipient', 'name email role')
      .populate('property', 'title address.city')
      .populate('rental', 'rentalCode');
    const rows = payments.map((p) => ({
      date: fmtDate(p.paidAt),
      receipt: p.receiptNumber,
      property: p.property?.title || '—',
      payer: p.payer?.name || p.user?.name || '—',
      recipient: p.recipientName || p.recipient?.name || '—',
      type: p.type.replace(/_/g, ' '),
      method: p.method,
      amount: money(p.amount),
      status: p.status,
    }));
    const total = payments.reduce((s, p) => s + p.amount, 0);
    return {
      title: 'Rental Income Report',
      subtitle: `${fmtDate(from)} – ${fmtDate(to)} • ${req.user.role === 'superadmin' ? 'All portfolios' : req.user.name}`,
      columns: [
        { key: 'date', label: 'Date', weight: 1 },
        { key: 'receipt', label: 'Receipt', weight: 1.4 },
        { key: 'property', label: 'Property', weight: 2 },
        { key: 'payer', label: 'Payer', weight: 1.4 },
        { key: 'recipient', label: 'Recipient', weight: 1.4 },
        { key: 'type', label: 'Type', weight: 1.1 },
        { key: 'method', label: 'Method', weight: 1 },
        { key: 'amount', label: 'Amount (₹)', weight: 1.1, align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Total collected', value: `₹${money(total)}` },
        { label: 'Platform fees / deductions', value: '₹0' },
        { label: 'Transactions', value: payments.length },
      ],
      json: { payments, total, fees: 0, from, to },
    };
  }

  if (type === 'occupancy') {
    const properties = await Property.find({ ...scope, status: { $ne: 'archived' } })
      .select('title propertyId address type availability status rent price')
      .populate('owner', 'name');
    const rentals = await Rental.find({ ...scope, status: { $in: ['active', 'ending'] } }).populate('tenant', 'name').populate('property', 'title');
    const customerByProperty = new Map(rentals.map((r) => [String(r.property?._id || r.property), r.tenant?.name || '—']));
    const rows = properties.map((p) => ({
      property: p.title,
      propertyId: p.propertyId,
      city: p.address?.city || '—',
      type: p.type,
      availability: p.availability,
      status: p.status,
      tenant: customerByProperty.get(String(p._id)) || '—',
      rent: money(p.rent || p.price),
    }));
    const occupied = properties.filter((p) => p.availability === 'occupied').length;
    return {
      title: 'Occupancy Report',
      subtitle: `${properties.length} properties • Generated ${fmtDate(new Date())}`,
      columns: [
        { key: 'property', label: 'Property', weight: 2.2 },
        { key: 'city', label: 'City', weight: 1.2 },
        { key: 'type', label: 'Type', weight: 1 },
        { key: 'availability', label: 'Availability', weight: 1.2 },
        { key: 'tenant', label: 'Customer', weight: 1.5 },
        { key: 'rent', label: 'Rent (₹)', weight: 1, align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Total properties', value: properties.length },
        { label: 'Occupied', value: occupied },
        { label: 'Vacant', value: properties.filter((p) => p.availability === 'available').length },
        { label: 'Occupancy', value: `${properties.length ? Math.round((occupied / properties.length) * 100) : 0}%` },
      ],
      json: { properties, occupied },
    };
  }

  if (type === 'tenant-payments' || type === 'customer-payments') {
    const rentals = await Rental.find({ ...scope, status: { $in: ['active', 'ending', 'ended', 'terminated'] } })
      .populate('tenant', 'name email')
      .populate('property', 'title');
    const rows = rentals.map((r) => {
      const paid = (r.paymentSchedule || []).filter((i) => i.status === 'paid').reduce((s, i) => s + (i.paidAmount || i.amount), 0);
      const outstanding = (r.paymentSchedule || []).filter((i) => ['pending', 'overdue', 'partial'].includes(i.status)).reduce((s, i) => s + i.amount + (i.lateFee || 0) - (i.paidAmount || 0), 0);
      return {
        customer: r.tenant?.name || '—',
        property: r.property?.title || '—',
        rent: money(r.rentAmount),
        paid: money(paid),
        outstanding: money(outstanding),
        status: r.status,
        end: fmtDate(r.endDate),
      };
    });
    const totalOutstanding = rentals.reduce((s, r) => s + (r.paymentSchedule || []).filter((i) => ['pending', 'overdue', 'partial'].includes(i.status)).reduce((a, i) => a + i.amount + (i.lateFee || 0) - (i.paidAmount || 0), 0), 0);
    return {
      title: 'Customer Rent Payment History',
      subtitle: `${rentals.length} leases • ${fmtDate(from)} – ${fmtDate(to)}`,
      columns: [
        { key: 'customer', label: 'Customer', weight: 1.6 },
        { key: 'property', label: 'Property', weight: 2.2 },
        { key: 'rent', label: 'Monthly Rent', weight: 1.1, align: 'right' },
        { key: 'paid', label: 'Paid', weight: 1.1, align: 'right' },
        { key: 'outstanding', label: 'Outstanding', weight: 1.1, align: 'right' },
        { key: 'status', label: 'Lease', weight: 1 },
      ],
      rows,
      summary: [
        { label: 'Leases', value: rentals.length },
        { label: 'Outstanding', value: `₹${money(totalOutstanding)}` },
      ],
      json: { rentals },
    };
  }

  if (type === 'agent-performance') {
    const agents = await User.find({ role: 'agent' }).select('name email commissionRate approvalStatus');
    const rows = [];
    for (const agent of agents) {
      const props = await Property.find({ agent: agent._id }).select('_id');
      const propIds = props.map((p) => p._id);
      const [leads, appointments, conversions, rentals] = await Promise.all([
        Inquiry.countDocuments({ $or: [{ assignedTo: agent._id }, { property: { $in: propIds } }] }),
        Appointment.countDocuments({ agent: agent._id }),
        Inquiry.countDocuments({ $or: [{ assignedTo: agent._id }, { property: { $in: propIds } }], status: 'converted' }),
        Rental.find({ agent: agent._id, status: { $in: ['active', 'ending'] } }).select('rentAmount'),
      ]);
      const brokerage = rentals.reduce((s, r) => s + Math.round((r.rentAmount * (agent.commissionRate || 2.5)) / 100), 0);
      rows.push({
        agent: agent.name,
        email: agent.email,
        properties: props.length,
        leads,
        appointments,
        conversions,
        conversionRate: leads ? `${Math.round((conversions / leads) * 100)}%` : '0%',
        brokerage: money(brokerage),
        status: agent.approvalStatus,
      });
    }
    return {
      title: 'Agent Performance Report',
      subtitle: `${agents.length} agents • Generated ${fmtDate(new Date())}`,
      columns: [
        { key: 'agent', label: 'Agent', weight: 1.6 },
        { key: 'properties', label: 'Listings', weight: 0.9, align: 'right' },
        { key: 'leads', label: 'Leads', weight: 0.8, align: 'right' },
        { key: 'appointments', label: 'Visits', weight: 0.8, align: 'right' },
        { key: 'conversions', label: 'Won', weight: 0.8, align: 'right' },
        { key: 'conversionRate', label: 'Rate', weight: 0.8, align: 'right' },
        { key: 'brokerage', label: 'Brokerage estimate (₹)', weight: 1.2, align: 'right' },
      ],
      rows,
      summary: [{ label: 'Agents', value: agents.length }],
      json: { agents: rows },
    };
  }

  if (type === 'brokerage' || type === 'commissions') {
    if (!['superadmin', 'agent'].includes(req.user.role)) {
      throw ApiError.forbidden('Brokerage reports are available to agents and Super Admin only');
    }
    const filter = {
      sourceType: 'brokerage',
      createdAt: { $gte: from, $lte: to },
      ...(req.user.role === 'agent' ? { recipient: req.user._id } : {}),
    };
    const payouts = await Payout.find(filter).sort({ createdAt: -1 })
      .populate('recipient', 'name email')
      .populate('purchase', 'purchaseCode totalAmount');
    const rows = payouts.map((p) => ({
      date: fmtDate(p.createdAt),
      code: p.payoutCode,
      agent: p.recipient?.name || '—',
      purchase: p.purchase?.purchaseCode || '—',
      amount: money(p.amount),
      status: p.status,
    }));
    const total = payouts.reduce((s, p) => s + p.amount, 0);
    return {
      title: 'Brokerage Payout Report',
      subtitle: `${fmtDate(from)} – ${fmtDate(to)} • Separately agreed brokerage only; PropertyHub deducts nothing`,
      columns: [
        { key: 'date', label: 'Date', weight: 1 },
        { key: 'code', label: 'Payout', weight: 1.4 },
        { key: 'agent', label: 'Agent', weight: 1.5 },
        { key: 'purchase', label: 'Purchase', weight: 1.4 },
        { key: 'amount', label: 'Brokerage (₹)', weight: 1.1, align: 'right' },
        { key: 'status', label: 'Status', weight: 1 },
      ],
      rows,
      summary: [
        { label: 'Total brokerage', value: `₹${money(total)}` },
        { label: 'PropertyHub deduction', value: '₹0' },
        { label: 'Payouts', value: payouts.length },
      ],
      json: { payouts, total, platformDeduction: 0 },
    };
  }

  if (type === 'property-performance') {
    const properties = await Property.find({ ...scope, status: { $ne: 'archived' } }).select('title propertyId views inquiriesCount rating reviewCount address.city rent price');
    const rentals = await Rental.find({ ...scope }).select('property rentAmount status');
    const rentalsByProp = new Map();
    rentals.forEach((r) => {
      const key = String(r.property);
      const entry = rentalsByProp.get(key) || { count: 0, rent: 0 };
      entry.count += 1;
      entry.rent += r.rentAmount || 0;
      rentalsByProp.set(key, entry);
    });
    const rows = properties.map((p) => ({
      property: p.title,
      city: p.address?.city || '—',
      views: p.views || 0,
      inquiries: p.inquiriesCount || 0,
      leases: rentalsByProp.get(String(p._id))?.count || 0,
      rent: money(p.rent || p.price),
      rating: p.rating || 0,
    }));
    return {
      title: 'Property Performance Report',
      subtitle: `${properties.length} listings • Generated ${fmtDate(new Date())}`,
      columns: [
        { key: 'property', label: 'Property', weight: 2.4 },
        { key: 'city', label: 'City', weight: 1.2 },
        { key: 'views', label: 'Views', weight: 0.8, align: 'right' },
        { key: 'inquiries', label: 'Leads', weight: 0.8, align: 'right' },
        { key: 'leases', label: 'Leases', weight: 0.8, align: 'right' },
        { key: 'rating', label: 'Rating', weight: 0.8, align: 'right' },
      ],
      rows,
      summary: [
        { label: 'Listings', value: properties.length },
        { label: 'Total views', value: properties.reduce((s, p) => s + (p.views || 0), 0) },
        { label: 'Total leads', value: properties.reduce((s, p) => s + (p.inquiriesCount || 0), 0) },
      ],
      json: { properties },
    };
  }

  throw ApiError.badRequest('Unknown report type');
}

const TYPES = ['income', 'occupancy', 'customer-payments', 'tenant-payments', 'agent-performance', 'brokerage', 'commissions', 'property-performance'];

/** GET /api/reports/:type?format=csv|pdf */
const report = asyncHandler(async (req, res) => {
  if (!TYPES.includes(req.params.type)) throw ApiError.notFound('Report type not found');
  const data = await buildReport(req.params.type, req);
  const format = req.query.format || 'json';

  if (format === 'csv') {
    const csv = toCSV(data.columns, data.rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="propertyhub-${req.params.type}-${Date.now()}.csv"`);
    return res.send(`\uFEFF${csv}`);
  }
  if (format === 'pdf') {
    const pdf = await generateReportPDF(data);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="propertyhub-${req.params.type}-${Date.now()}.pdf"`);
    return res.send(pdf);
  }
  res.json({ success: true, data });
});

module.exports = { report, TYPES };
