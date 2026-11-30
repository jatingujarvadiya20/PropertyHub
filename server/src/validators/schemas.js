'use strict';

const { z } = require('zod');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[a-z]/, 'Password needs a lowercase letter')
  .regex(/[A-Z]/, 'Password needs an uppercase letter')
  .regex(/[0-9]/, 'Password needs a number');

const register = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  password,
  role: z.enum(['owner', 'agent', 'customer']).default('customer'),
  company: z.string().trim().max(120).optional(),
  licenseNumber: z.string().trim().max(60).optional(),
  acceptTerms: z.boolean().optional(),
});

const login = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const forgotPassword = z.object({ email: z.string().trim().toLowerCase().email() });
const resetOtp = z.object({
  email: z.string().trim().toLowerCase().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});
const resetPassword = resetOtp.extend({ password });
const changePassword = z.object({ currentPassword: z.string().min(1), newPassword: password });
const verifyEmail = z.object({ token: z.string().min(10) });

const updateProfile = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  bio: z.string().max(600).optional(),
  avatar: z.string().max(1000).optional(),
  company: z.string().max(120).optional(),
  licenseNumber: z.string().max(60).optional(),
  experienceYears: z.coerce.number().min(0).max(60).optional(),
  staffSkills: z.array(z.string()).optional(),
  address: z
    .object({
      line1: z.string().max(200).optional(),
      city: z.string().max(80).optional(),
      state: z.string().max(80).optional(),
      country: z.string().max(80).optional(),
      zip: z.string().max(12).optional(),
    })
    .optional(),
  preferences: z
    .object({ emailNotifications: z.boolean().optional(), pushNotifications: z.boolean().optional() })
    .optional(),
});

const propertyImage = z.object({
  url: z.string().min(1),
  publicId: z.string().optional(),
  caption: z.string().max(200).optional(),
  isCover: z.boolean().optional(),
});

const nearbyItem = z.object({
  name: z.string().min(1).max(120),
  type: z.enum(['school', 'college', 'workplace', 'hospital', 'transport', 'shopping', 'park', 'other']),
  distanceKm: z.coerce.number().min(0).max(100),
});

const propertyBody = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(140),
  description: z.string().trim().min(20, 'Description must be at least 20 characters').max(5000),
  type: z.enum(['apartment', 'house', 'villa', 'bungalow', 'plot', 'office', 'commercial', 'pg']),
  category: z.enum(['sale', 'rent', 'commercial']),
  price: z.coerce.number().min(0).default(0),
  rent: z.coerce.number().min(0).default(0),
  deposit: z.coerce.number().min(0).default(0),
  maintenanceCharge: z.coerce.number().min(0).default(0),
  serviceCharge: z.coerce.number().min(0).default(0),
  area: z.coerce.number().min(1, 'Area is required'),
  areaUnit: z.enum(['sqft', 'sqm', 'sqyd']).default('sqft'),
  bedrooms: z.coerce.number().min(0).max(50).default(0),
  bathrooms: z.coerce.number().min(0).max(50).default(0),
  balconies: z.coerce.number().min(0).max(20).default(0),
  floorNumber: z.coerce.number().min(-5).max(200).default(0),
  totalFloors: z.coerce.number().min(0).max(200).default(0),
  yearBuilt: z.coerce.number().min(1800).max(2100).optional(),
  furnishing: z.enum(['unfurnished', 'semi_furnished', 'fully_furnished']).default('unfurnished'),
  parking: z.coerce.number().min(0).max(50).default(0),
  petFriendly: z.coerce.boolean().default(false),
  amenities: z.array(z.string()).default([]),
  address: z.object({
    line1: z.string().min(3, 'Address is required'),
    line2: z.string().optional(),
    city: z.string().min(2, 'City is required'),
    state: z.string().min(2, 'State is required'),
    country: z.string().default('India'),
    zip: z.string().optional(),
    landmark: z.string().optional(),
  }),
  location: z
    .object({
      type: z.literal('Point').default('Point'),
      coordinates: z.array(z.coerce.number()).length(2, 'Provide longitude and latitude'),
    })
    .optional(),
  nearby: z.array(nearbyItem).optional(),
  pgDetails: z
    .object({
      roomType: z.enum(['single', 'double', 'triple', 'dormitory']).default('single'),
      genderPolicy: z.enum(['boys', 'girls', 'coed', 'unisex']).default('unisex'),
      food: z.enum(['veg', 'nonveg', 'both', 'none']).default('none'),
      idealFor: z.array(z.enum(['student', 'worker', 'employee'])).default([]),
      totalBeds: z.coerce.number().min(0).max(500).default(0),
      availableBeds: z.coerce.number().min(0).max(500).default(0),
      stayDuration: z.enum(['monthly', 'quarterly', 'yearly', 'flexible']).default('monthly'),
      houseRules: z.string().max(500).optional(),
    })
    .optional(),
  images: z.array(propertyImage).optional(),
  videos: z.array(z.object({ url: z.string(), publicId: z.string().optional(), title: z.string().optional() })).optional(),
  owner: objectId.optional(),
  agent: objectId.optional().or(z.literal('')),
  commissionRate: z.coerce.number().min(0).max(25).optional(),
  featured: z.boolean().optional(),
  availableFrom: z.coerce.date().optional(),
  saveAsDraft: z.boolean().optional(),
});

const inquiryCreate = z.object({
  property: objectId.optional(),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional(),
  message: z.string().trim().min(10, 'Please add a little more detail').max(3000),
  type: z.enum(['info', 'visit', 'callback', 'offer', 'contact']).default('info'),
  subject: z.string().max(160).optional(),
  budget: z.object({ min: z.coerce.number().optional(), max: z.coerce.number().optional() }).optional(),
});

const appointmentCreate = z.object({
  property: objectId,
  scheduledAt: z.coerce.date().refine((d) => d.getTime() > Date.now(), 'Choose a future date and time'),
  durationMinutes: z.coerce.number().min(15).max(240).default(30),
  mode: z.enum(['in_person', 'video', 'phone']).default('in_person'),
  notes: z.string().max(1000).optional(),
});

const applicationCreate = z.object({
  property: objectId,
  message: z.string().max(2000).optional(),
  moveInDate: z.coerce.date().optional(),
  leaseTermMonths: z.coerce.number().min(1).max(120).default(11),
  occupants: z.coerce.number().min(1).max(30).default(1),
  employment: z
    .object({
      employer: z.string().max(120).optional(),
      jobTitle: z.string().max(120).optional(),
      monthlyIncome: z.coerce.number().min(0).optional(),
    })
    .optional(),
});

const agreementCreate = z.object({
  application: objectId.optional(),
  property: objectId.optional(),
  tenant: objectId.optional(),
  tenantEmail: z.string().email().optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  monthlyRent: z.coerce.number().min(1),
  securityDeposit: z.coerce.number().min(0).default(0),
  dueDay: z.coerce.number().min(1).max(28).default(5),
  noticePeriodDays: z.coerce.number().min(0).max(180).default(30),
  rentEscalationPercent: z.coerce.number().min(0).max(100).default(0),
  terms: z.string().min(20).max(20000).optional(),
  clauses: z.array(z.object({ title: z.string(), body: z.string() })).optional(),
});

const signAgreement = z.object({
  name: z.string().min(2).max(80),
  accepted: z.literal(true),
});

const rentalCancel = z.object({
  reason: z.string().trim().min(10, 'Give a reason of at least 10 characters').max(500),
});

const maintenanceCreate = z.object({
  property: objectId,
  title: z.string().trim().min(5).max(140),
  description: z.string().trim().min(10).max(3000),
  category: z.enum(['plumbing', 'electrical', 'appliance', 'structural', 'cleaning', 'hvac', 'pest_control', 'other']).default('other'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  images: z.array(z.object({ url: z.string(), publicId: z.string().optional() })).optional(),
  deadline: z.coerce.date().optional(),
});

const reviewCreate = z.object({
  property: objectId,
  rating: z.coerce.number().min(1).max(5),
  title: z.string().max(120).optional(),
  comment: z.string().trim().min(5).max(2000),
});

const messageCreate = z.object({
  conversationId: objectId,
  text: z.string().trim().min(1).max(4000),
  attachments: z.array(z.object({ url: z.string(), name: z.string().optional(), type: z.string().optional() })).optional(),
});

const conversationStart = z.object({
  userId: objectId,
  propertyId: objectId.optional(),
  subject: z.string().max(160).optional(),
});

const paymentOrder = z.object({
  type: z.enum(['rent', 'security_deposit', 'booking', 'purchase_installment', 'service_charge', 'late_fee', 'maintenance']),
  rentalId: objectId.optional(),
  scheduleItemId: objectId.optional(),
  propertyId: objectId.optional(),
  purchaseId: objectId.optional(),
  installmentId: objectId.optional(),
  recipientId: objectId.optional(),
  amount: z.coerce.number().min(0).optional(),
  description: z.string().max(300).optional(),
  idempotencyKey: z.string().max(120).optional(),
});

const paymentVerify = z.object({
  paymentId: objectId,
  razorpay_order_id: z.string().min(4),
  razorpay_payment_id: z.string().min(4),
  razorpay_signature: z.string().min(2),
});

const manualPayment = z.object({
  rentalId: objectId,
  scheduleItemId: objectId.optional(),
  type: z.enum(['rent', 'security_deposit', 'late_fee', 'service_charge']).default('rent'),
  amount: z.coerce.number().min(1),
  method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque']),
  notes: z.string().max(500).optional(),
  paidAt: z.coerce.date().optional(),
});

const paymentLinkSend = z.object({
  phone: z.string().trim().min(10, 'Enter the full mobile number').max(20),
  userId: objectId,
  type: z.enum(['rent', 'security_deposit', 'booking', 'purchase_installment', 'service_charge', 'late_fee', 'maintenance', 'other']),
  rentalId: objectId.optional(),
  scheduleItemId: objectId.optional(),
  propertyId: objectId.optional(),
  purchaseId: objectId.optional(),
  installmentId: objectId.optional(),
  recipientId: objectId.optional(),
  amount: z.coerce.number().min(1).optional(),
  description: z.string().trim().max(300).optional(),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
  idempotencyKey: z.string().max(120).optional(),
});

const paymentDispute = z.object({
  reason: z.string().trim().min(10, 'Describe the dispute in at least 10 characters').max(600),
});

const disputeResolution = z.object({
  resolution: z.string().trim().min(10, 'Describe the resolution in at least 10 characters').max(600),
  status: z.enum(['under_review', 'resolved']).default('resolved'),
});

const purchaseCreate = z.object({
  buyer: objectId,
  propertyId: objectId,
  totalAmount: z.coerce.number().min(1),
  bookingAmount: z.coerce.number().min(0).default(0),
  brokerageRate: z.coerce.number().min(0).max(25).default(0),
  notes: z.string().max(500).optional(),
});

const purchaseInstallment = z.object({
  label: z.string().trim().min(1).max(80).default('Installment'),
  amount: z.coerce.number().min(1),
  dueDate: z.coerce.date().optional(),
});

const payoutCreate = z.object({
  recipient: objectId,
  recipientRole: z.enum(['owner', 'agent', 'staff']),
  amount: z.coerce.number().min(1),
  sourceType: z.enum(['rent', 'sale', 'maintenance', 'brokerage', 'refund_adjustment']),
  sourceId: objectId.optional(),
  description: z.string().trim().min(3).max(240),
  fundAccountId: z.string().trim().max(120).optional(),
});

const payoutApprove = z.object({
  fundAccountId: z.string().trim().max(120).optional(),
});

const estimateRent = z.object({
  city: z.string().min(2),
  type: z.enum(['apartment', 'house', 'villa', 'bungalow', 'plot', 'office', 'commercial']).default('apartment'),
  area: z.coerce.number().min(100).max(100000),
  bedrooms: z.coerce.number().min(0).max(20).default(2),
  furnishing: z.enum(['unfurnished', 'semi_furnished', 'fully_furnished']).default('unfurnished'),
  amenities: z.array(z.string()).default([]),
});

const aiChat = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).max(20).optional(),
});

const googleImportToggle = z.object({
  enabled: z.boolean(),
});

const googleImport = z.object({
  query: z.string().trim().min(3, 'Describe the property or area to search').max(160),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  type: z.enum(['apartment', 'house', 'villa', 'bungalow', 'plot', 'office', 'commercial', 'pg']).optional(),
  category: z.enum(['rent', 'sale', 'commercial']).default('rent'),
  limit: z.coerce.number().int().min(1).max(20).default(8),
  publish: z.boolean().default(true),
});

module.exports = {
  objectId,
  password,
  register,
  login,
  forgotPassword,
  resetOtp,
  resetPassword,
  changePassword,
  verifyEmail,
  updateProfile,
  propertyBody,
  inquiryCreate,
  appointmentCreate,
  applicationCreate,
  agreementCreate,
  signAgreement,
  rentalCancel,
  maintenanceCreate,
  reviewCreate,
  messageCreate,
  conversationStart,
  paymentOrder,
  paymentVerify,
  manualPayment,
  paymentLinkSend,
  paymentDispute,
  disputeResolution,
  purchaseCreate,
  purchaseInstallment,
  payoutCreate,
  payoutApprove,
  estimateRent,
  aiChat,
  googleImport,
  googleImportToggle,
};
