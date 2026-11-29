'use strict';

const Rental = require('../models/Rental');
const RentalAgreement = require('../models/RentalAgreement');
const Property = require('../models/Property');
const RentalApplication = require('../models/RentalApplication');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { buildRentSchedule } = require('../utils/rent');
const { rentalCode, agreementNumber } = require('../utils/ids');
const { notifyUser, emitStatsUpdated } = require('../utils/notify');
const logger = require('../utils/logger');

function defaultTerms({ owner, tenant, property, startDate, endDate, monthlyRent, securityDeposit, dueDay, noticePeriodDays }) {
  return `This Rental Agreement is made between ${owner?.name || 'the Owner'} ("Landlord") and ${tenant?.name || 'the Customer'} ("Customer") for the property located at ${property?.address?.line1 || ''}, ${property?.address?.city || ''}.

1. TERM: The tenancy begins on ${new Date(startDate).toDateString()} and ends on ${new Date(endDate).toDateString()}, unless renewed or terminated earlier in accordance with this agreement.
2. RENT: The Customer agrees to pay a monthly rent of INR ${Number(monthlyRent).toLocaleString('en-IN')}, due on or before the ${dueDay}th day of each calendar month.
3. SECURITY DEPOSIT: The Customer has agreed to a refundable security deposit of INR ${Number(securityDeposit).toLocaleString('en-IN')}, refundable after deduction of unpaid rent, utilities, or damage beyond normal wear and tear.
4. UTILITIES: Electricity, water, internet and other utility charges are payable by the Customer unless explicitly included in the rent.
5. USE: The premises shall be used for residential purposes only and shall not be sub-let without the Landlord's written consent.
6. MAINTENANCE: The Customer shall keep the premises clean and report structural or major repair requirements through PropertyHub. Routine minor maintenance is the Customer's responsibility.
7. INSPECTION: The Landlord may inspect the premises with at least 24 hours' prior notice.
8. NOTICE: Either party may terminate this agreement by providing ${noticePeriodDays} days' written notice through the PropertyHub platform.
9. DEFAULT: Late rent beyond the grace period attracts the penalty configured in the rental schedule. Persistent default may lead to termination and recovery proceedings.
10. GOVERNING LAW: This agreement is governed by the laws of India. Disputes shall first be attempted to be resolved amicably through PropertyHub support.

Both parties confirm they have read, understood and voluntarily accepted these terms. Electronic signatures recorded by PropertyHub are valid and binding.`;
}

function defaultClauses() {
  return [
    { title: 'Pets', body: 'Pets are permitted only with prior written approval from the Landlord and subject to any society rules.' },
    { title: 'Alterations', body: 'No structural alterations or painting may be undertaken without the Landlord’s written consent.' },
    { title: 'Guests', body: 'Guests staying beyond 14 consecutive days must be disclosed to the Landlord.' },
  ];
}

/** Create a rental + schedule once an agreement is fully signed. */
async function activateLease(agreement, actorId) {
  let rental = agreement.rental ? await Rental.findById(agreement.rental) : null;
  const property = await Property.findById(agreement.property);
  if (!property) throw ApiError.notFound('Property not found');

  if (!rental) {
    rental = await Rental.create({
      rentalCode: rentalCode(),
      property: agreement.property,
      owner: agreement.owner,
      tenant: agreement.tenant,
      agreement: agreement._id,
      application: agreement.application,
      rentAmount: agreement.monthlyRent,
      depositAmount: agreement.securityDeposit,
      startDate: agreement.startDate,
      endDate: agreement.endDate,
      dueDay: agreement.dueDay,
      status: 'active',
      deposit: { status: 'pending', heldAmount: 0 },
      paymentSchedule: buildRentSchedule({
        startDate: agreement.startDate,
        endDate: agreement.endDate,
        monthlyRent: agreement.monthlyRent,
        dueDay: agreement.dueDay,
      }),
    });
  } else {
    rental.status = 'active';
    rental.rentAmount = agreement.monthlyRent;
    rental.depositAmount = agreement.securityDeposit;
    rental.startDate = agreement.startDate;
    rental.endDate = agreement.endDate;
    rental.dueDay = agreement.dueDay;
    if (!rental.paymentSchedule?.length) {
      rental.paymentSchedule = buildRentSchedule({
        startDate: agreement.startDate,
        endDate: agreement.endDate,
        monthlyRent: agreement.monthlyRent,
        dueDay: agreement.dueDay,
      });
    }
    await rental.save();
  }

  agreement.rental = rental._id;
  agreement.status = 'active';
  agreement.activatedAt = new Date();
  await agreement.save();

  property.availability = 'occupied';
  property.history.push({ action: 'leased', note: `Lease ${rental.rentalCode} activated`, by: actorId });
  await property.save();
  emitStatsUpdated('lease');

  if (agreement.application) {
    await RentalApplication.findByIdAndUpdate(agreement.application, { status: 'approved', rental: rental._id, agreement: agreement._id });
  }

  const [owner, tenant] = await Promise.all([User.findById(agreement.owner), User.findById(agreement.tenant)]);
  await Promise.all([
    notifyUser(agreement.owner, {
      type: 'agreement',
      title: 'Lease activated',
      message: `${tenant?.name || 'The customer'} signed the agreement for ${property.title}.`,
      link: `/dashboard/rentals/${rental._id}`,
    }),
    notifyUser(agreement.tenant, {
      type: 'agreement',
      title: 'Your lease is active 🏡',
      message: `Welcome to ${property.title}. Your first rent is due on the ${agreement.dueDay}th.`,
      link: `/dashboard/rentals/${rental._id}`,
    }),
  ]);

  logger.info(`Lease activated: ${rental.rentalCode}`);
  return { rental, property, owner, tenant };
}

/** Owner approves an application → create the agreement draft. */
async function createAgreementForApplication(application, reviewerId) {
  const existing = await RentalAgreement.findOne({ application: application._id });
  if (existing) return existing;

  const [property, owner, tenant] = await Promise.all([
    Property.findById(application.property),
    User.findById(application.owner),
    User.findById(application.applicant),
  ]);
  if (!property) throw ApiError.notFound('Property not found');

  const startDate = application.moveInDate || new Date(Date.now() + 7 * 86400000);
  const end = new Date(startDate);
  end.setMonth(end.getMonth() + (application.leaseTermMonths || 11));
  const monthlyRent = property.rent || 0;
  const securityDeposit = property.deposit || monthlyRent * 2;

  const agreement = await RentalAgreement.create({
    agreementNumber: agreementNumber(),
    property: property._id,
    owner: application.owner,
    tenant: application.applicant,
    application: application._id,
    startDate,
    endDate: end,
    monthlyRent,
    securityDeposit,
    dueDay: 5,
    noticePeriodDays: 30,
    terms: defaultTerms({ owner, tenant, property, startDate, endDate: end, monthlyRent, securityDeposit, dueDay: 5, noticePeriodDays: 30 }),
    clauses: defaultClauses(),
    status: 'pending_owner',
    createdBy: reviewerId,
    sentAt: new Date(),
  });

  application.status = 'approved';
  application.reviewedBy = reviewerId;
  application.reviewedAt = new Date();
  application.agreement = agreement._id;
  await application.save();

  await notifyUser(application.applicant, {
    type: 'application',
    title: 'Application approved 🎉',
    message: `Your application for ${property.title} was approved. The rental agreement is awaiting signatures.`,
    link: '/dashboard/applications',
  });
  await notifyUser(application.owner, {
    type: 'agreement',
    title: 'Agreement ready for signature',
    message: `Review and sign the agreement for ${property.title}.`,
    link: `/dashboard/rentals?agreement=${agreement._id}`,
  });

  return agreement;
}

module.exports = { activateLease, createAgreementForApplication, defaultTerms, defaultClauses };
