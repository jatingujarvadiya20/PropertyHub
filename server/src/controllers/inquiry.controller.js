'use strict';

const Inquiry = require('../models/Inquiry');
const Property = require('../models/Property');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { asyncHandler, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');
const { notifyUser } = require('../utils/notify');
const audit = require('../utils/audit');

const POPULATE = [
  { path: 'property', select: 'title slug propertyId images address rent price category owner agent' },
  { path: 'user', select: 'name email avatar role' },
  { path: 'assignedTo', select: 'name email avatar' },
];

/** POST /api/inquiries – public or authenticated */
const create = asyncHandler(async (req, res) => {
  let property = null;
  if (req.body.property) {
    property = await Property.findById(req.body.property);
    if (!property) throw ApiError.notFound('Property not found');
  }
  if (req.body.type !== 'contact' && !property) throw ApiError.badRequest('Property is required');

  const inquiry = await Inquiry.create({
    property: property?._id,
    user: req.user?._id,
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone,
    message: req.body.message,
    type: req.body.type,
    subject: req.body.subject || (property ? `Inquiry about ${property.title}` : 'Website contact'),
    budget: req.body.budget,
    owner: property?.owner,
    assignedTo: property?.agent,
    source: req.user ? 'authenticated' : 'website',
  });

  if (property) {
    await Property.findByIdAndUpdate(property._id, { $inc: { inquiriesCount: 1 } });
    await notifyUser(property.owner, {
      type: 'inquiry',
      title: 'New property inquiry',
      message: `${inquiry.name} is interested in ${property.title}.`,
      link: '/dashboard/inquiries',
    });
    if (property.agent) {
      await notifyUser(property.agent, {
        type: 'inquiry',
        title: 'New lead assigned',
        message: `${inquiry.name} – ${property.title}`,
        link: '/dashboard/inquiries',
      });
    }
  } else {
    const admins = await User.find({ role: 'superadmin', isActive: true }).select('_id');
    await Promise.all(admins.map((a) => notifyUser(a._id, { type: 'inquiry', title: 'New contact message', message: `${inquiry.name}: ${inquiry.subject}`, link: '/dashboard/inquiries' })));
  }

  await audit(req, { action: 'inquiry.created', entity: 'Inquiry', entityId: inquiry._id, description: inquiry.subject });
  res.status(201).json({ success: true, message: 'Thanks! Your message has been sent. We will get back to you shortly.', data: { id: inquiry._id } });
});

/** GET /api/inquiries */
const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = {};
  if (req.user.role === 'superadmin') { /* all */ }
  else if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'agent') {
    const props = await Property.find({ agent: req.user._id }).select('_id');
    filter.$or = [{ assignedTo: req.user._id }, { property: { $in: props.map((p) => p._id) } }];
  } else filter.user = req.user._id;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.type) filter.type = req.query.type;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    const or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }];
    if (filter.$or) filter.$and = [{ $or: filter.$or }, { $or: or }];
    else filter.$or = or;
  }
  const [data, total] = await Promise.all([
    Inquiry.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POPULATE),
    Inquiry.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: paginationMeta(total, page, limit) });
});

/** GET /api/inquiries/:id */
const getOne = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findById(req.params.id).populate(POPULATE);
  if (!inquiry) throw ApiError.notFound('Inquiry not found');
  const allowed =
    req.user.role === 'superadmin' ||
    (inquiry.owner && String(inquiry.owner) === String(req.user._id)) ||
    (inquiry.assignedTo && String(inquiry.assignedTo._id) === String(req.user._id)) ||
    (inquiry.user && String(inquiry.user._id) === String(req.user._id));
  if (!allowed) throw ApiError.forbidden('No access to this inquiry');
  if (!inquiry.isRead && req.user.role !== 'customer') {
    inquiry.isRead = true;
    await inquiry.save();
  }
  res.json({ success: true, data: inquiry });
});

/** PATCH /api/inquiries/:id/status */
const updateStatus = asyncHandler(async (req, res) => {
  const allowed = ['new', 'contacted', 'qualified', 'converted', 'closed', 'spam'];
  if (!allowed.includes(req.body.status)) throw ApiError.badRequest('Invalid status');
  const inquiry = await Inquiry.findById(req.params.id).populate('property', 'title owner agent');
  if (!inquiry) throw ApiError.notFound('Inquiry not found');
  const permitted =
    req.user.role === 'superadmin' ||
    (inquiry.owner && String(inquiry.owner) === String(req.user._id)) ||
    (inquiry.assignedTo && String(inquiry.assignedTo) === String(req.user._id)) ||
    (inquiry.property?.agent && String(inquiry.property.agent) === String(req.user._id));
  if (!permitted) throw ApiError.forbidden('Not permitted to update this inquiry');
  inquiry.status = req.body.status;
  if (req.body.status === 'contacted') inquiry.isRead = true;
  await inquiry.save();
  res.json({ success: true, message: `Lead marked ${req.body.status}`, data: inquiry });
});

/** POST /api/inquiries/:id/respond */
const respond = asyncHandler(async (req, res) => {
  if (!req.body.message?.trim()) throw ApiError.badRequest('Response message is required');
  const inquiry = await Inquiry.findById(req.params.id);
  if (!inquiry) throw ApiError.notFound('Inquiry not found');
  const permitted =
    req.user.role === 'superadmin' ||
    (inquiry.owner && String(inquiry.owner) === String(req.user._id)) ||
    (inquiry.assignedTo && String(inquiry.assignedTo) === String(req.user._id));
  if (!permitted) throw ApiError.forbidden('Not permitted to respond');
  inquiry.responses.push({ by: req.user._id, message: req.body.message });
  inquiry.status = inquiry.status === 'new' ? 'contacted' : inquiry.status;
  inquiry.isRead = true;
  await inquiry.save();
  if (inquiry.user) {
    await notifyUser(inquiry.user, {
      type: 'inquiry',
      title: 'Reply to your inquiry',
      message: req.body.message.slice(0, 180),
      link: '/dashboard/inquiries',
    });
  }
  await audit(req, { action: 'inquiry.responded', entity: 'Inquiry', entityId: inquiry._id, description: inquiry.subject });
  res.json({ success: true, message: 'Response sent', data: inquiry });
});

/** PATCH /api/inquiries/:id/assign */
const assign = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findById(req.params.id);
  if (!inquiry) throw ApiError.notFound('Inquiry not found');
  if (req.user.role !== 'superadmin' && String(inquiry.owner) !== String(req.user._id)) throw ApiError.forbidden('Only the owner can assign leads');
  const agent = await User.findById(req.body.agentId);
  if (!agent || agent.role !== 'agent') throw ApiError.badRequest('Select a valid agent');
  inquiry.assignedTo = agent._id;
  await inquiry.save();
  await notifyUser(agent._id, { type: 'inquiry', title: 'Lead assigned to you', message: `${inquiry.name}: ${inquiry.subject}`, link: '/dashboard/inquiries' });
  res.json({ success: true, message: 'Lead assigned', data: inquiry });
});

/** GET /api/inquiries/agents/list – agents for assignment */
const agents = asyncHandler(async (req, res) => {
  const list = await User.find({ role: 'agent', approvalStatus: 'approved', isActive: true }).select('name email avatar');
  res.json({ success: true, data: list });
});

module.exports = { create, list, getOne, updateStatus, respond, assign, agents };
