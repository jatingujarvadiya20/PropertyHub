'use strict';

/* PropertyHub API smoke test. Run with the server up: npm run smoke */
const BASE = process.env.SMOKE_BASE || 'http://localhost:5000/api';
const PASSWORD = process.env.SEED_PASSWORD || 'PropertyHub@123';

let passed = 0;
const failures = [];

async function req(method, path, { token, body, raw } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) return { res, buffer: Buffer.from(await res.arrayBuffer()) };
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  return { res, json };
}

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push({ name, message: err.message });
    console.log(`  ✗ ${name} — ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

async function login(email) {
  const { res, json } = await req('POST', '/auth/login', { body: { email, password: PASSWORD } });
  assert(res.ok, `login ${email} failed (${res.status}): ${json.message}`);
  return json.data;
}

async function waitForServer() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Server did not become healthy');
}

async function main() {
  console.log('\nPropertyHub smoke test\n=====================');
  await waitForServer();

  let admin; let owner; let agent; let renter; let customer; let staff;

  await check('health endpoint + integrations', async () => {
    const { res, json } = await req('GET', '/health');
    assert(res.ok && json.success, 'health failed');
    assert(json.database === 'connected', 'database not connected');
  });

  await check('login: super admin', async () => { admin = await login('admin@propertyhub.dev'); assert(admin.user.role === 'superadmin'); });
  await check('login: owner', async () => { owner = await login('owner@propertyhub.dev'); assert(owner.user.role === 'owner'); });
  await check('login: agent', async () => { agent = await login('agent@propertyhub.dev'); assert(agent.user.role === 'agent'); });
  await check('login: customer with an active lease', async () => { renter = await login('customer3@propertyhub.dev'); assert(renter.user.role === 'customer'); });
  await check('login: customer', async () => { customer = await login('customer@propertyhub.dev'); assert(customer.user.role === 'customer'); });
  await check('login: staff', async () => { staff = await login('staff@propertyhub.dev'); assert(staff.user.role === 'staff'); });

  await check('lease form sees every property type and new customers', async () => {
    const leaseProps = await req('GET', '/properties/lease-options', { token: owner.accessToken });
    assert(leaseProps.res.ok, `lease options failed (${leaseProps.res.status})`);
    const types = new Set((leaseProps.json.data || []).map((p) => p.type));
    assert(types.size > 1 && ![...types].every((t) => t === 'pg'), 'lease options still only show PG listings');

    const email = `lease-customer-${Date.now()}@propertyhub.dev`;
    const registered = await req('POST', '/auth/register', {
      body: { name: 'Lease Customer', email, password: PASSWORD, role: 'customer', phone: '9876500000' },
    });
    assert(registered.res.status === 201, `customer registration failed (${registered.res.status}): ${registered.json.message}`);
    const directory = await req('GET', '/users/directory/customers', { token: owner.accessToken });
    assert(directory.res.ok && directory.json.data.some((u) => u.email === email), 'new customer missing from lease form picker');

    // Keep the demo catalog clean after verifying the signup flow.
    await req('DELETE', `/users/${registered.json.data.user._id}`, { token: admin.accessToken });
  });

  await check('payment history is private per user; admin sees all', async () => {
    const renterHistory = await req('GET', '/payments?limit=100', { token: renter.accessToken });
    assert(renterHistory.res.ok, `renter payments failed (${renterHistory.res.status})`);
    assert(renterHistory.json.data.length > 0, 'renter has no payments to verify');
    const target = renterHistory.json.data[0];

    const detail = await req('GET', `/payments/${target._id}`, { token: customer.accessToken });
    assert(detail.res.status === 403, `other customer opened a payment (${detail.res.status})`);

    const customerHistory = await req('GET', '/payments?limit=100', { token: customer.accessToken });
    assert(customerHistory.res.ok && !customerHistory.json.data.some((p) => p._id === target._id), 'other customer saw renter history');

    const adminHistory = await req('GET', '/payments?limit=100', { token: admin.accessToken });
    assert(adminHistory.res.ok && adminHistory.json.data.some((p) => p._id === target._id), 'admin cannot see all payments');
    const privateStaffPayment = adminHistory.json.data.find(
      (p) => p.recipientRole === 'staff' && p.payer?.email === 'customer@propertyhub.dev'
    );
    assert(privateStaffPayment, 'no customer-to-staff payment available for isolation check');

    const ownerHistory = await req('GET', '/payments?limit=100', { token: owner.accessToken });
    assert(ownerHistory.res.ok && !ownerHistory.json.data.some((p) => p._id === privateStaffPayment._id), 'owner saw unrelated customer payment');

    const staffHistory = await req('GET', '/payments?limit=100', { token: staff.accessToken });
    assert(staffHistory.res.ok && staffHistory.json.data.some((p) => p._id === privateStaffPayment._id), 'staff cannot see their own payment');
  });

  await check('real Razorpay config + unconfigured order error', async () => {
    const config = await req('GET', '/payments/config');
    assert(config.res.ok && config.json.data, 'payment config failed');
    const cfg = config.json.data;
    assert(['unavailable', 'razorpay'].includes(cfg.mode), `unexpected payment mode ${cfg.mode}`);
    assert(!/sandbox/i.test(JSON.stringify(cfg)), 'sandbox mode is still advertised');
    if (cfg.mode === 'unavailable') {
      assert(cfg.enabled === false, 'unavailable gateway must report enabled: false');
      assert(/simulated success is disabled/i.test(cfg.notice || ''), 'missing simulated-success-disabled notice');
    } else {
      assert(cfg.enabled === true && cfg.keyId, 'configured gateway must be enabled with a public key id');
    }

    // Order creation contacts the live gateway. Routine smoke runs should not
    // create real orders; set SMOKE_SKIP_LIVE_ORDER=false to exercise it.
    if (process.env.SMOKE_SKIP_LIVE_ORDER !== 'false' && cfg.mode === 'razorpay') {
      console.log('    • live order creation skipped (set SMOKE_SKIP_LIVE_ORDER=false to test it)');
      return;
    }

    const order = await req('POST', '/payments/order', {
      token: owner.accessToken,
      body: { type: 'maintenance', recipientId: staff.user._id, amount: 1000, description: 'Smoke test gateway availability' },
    });
    if (cfg.mode === 'unavailable') {
      assert(order.res.status === 503, `expected 503, got ${order.res.status}: ${order.json.message}`);
      assert(/Razorpay|keys/i.test(order.json.message || '') && /disabled|not configured/i.test(order.json.message || ''), 'gateway error is not clear');
      assert(!/sandbox/i.test(order.json.message || ''), 'sandbox fallback mentioned in gateway error');
    } else {
      assert(order.res.status === 201, `expected 201, got ${order.res.status}: ${order.json.message}`);
      assert(order.json.data?.mode === 'razorpay' && order.json.data?.order?.id, 'real Razorpay order missing');
    }
  });

  await check('manual payment links are admin-only and verify mobile numbers', async () => {
    const body = {
      phone: customer.user.phone || '9876543210',
      userId: customer.user._id,
      type: 'maintenance',
      recipientId: staff.user._id,
      amount: 1000,
      expiresInDays: 7,
      description: 'Smoke payment link check',
    };
    const denied = await req('POST', '/payments/payment-link', { token: customer.accessToken, body });
    assert(denied.res.status === 403, `customer should not send payment links, got ${denied.res.status}`);

    const mismatch = await req('POST', '/payments/payment-link', { token: admin.accessToken, body: { ...body, phone: '0000000000' } });
    assert(mismatch.res.status === 400, `unmatched mobile number should be rejected, got ${mismatch.res.status}`);
    assert(/mobile number does not match/i.test(mismatch.json.message || ''), 'mobile mismatch error is not clear');

    const config = await req('GET', '/payments/config');
    if (config.json.data?.mode === 'unavailable') {
      const unavailable = await req('POST', '/payments/payment-link', { token: admin.accessToken, body });
      assert(unavailable.res.status === 503, `expected gateway 503, got ${unavailable.res.status}: ${unavailable.json.message}`);
      assert(/Razorpay|keys/i.test(unavailable.json.message || ''), 'gateway error is not clear');
    } else if (process.env.SMOKE_SKIP_LIVE_ORDER === 'false') {
      console.log('    • live payment link creation skipped in smoke test');
    }
  });

  await check('public property search with filters', async () => {
    const { res, json } = await req('GET', '/properties?city=Mumbai&category=rent&bedrooms=2&sort=price_asc');
    assert(res.ok && Array.isArray(json.data), 'list failed');
    assert(json.meta.total >= 1, 'expected Mumbai rentals');
    assert(json.data.every((p) => p.status === 'approved'), 'public list leaked non-approved listing');
  });

  await check('homepage highlights', async () => {
    const { res, json } = await req('GET', '/properties/highlights');
    const featuredTypes = new Set((json.data?.featured || []).map((p) => p.type));
    assert(res.ok && json.data.featured.length > 0 && json.data.stats.properties >= 10, 'highlights missing');
    assert(typeof json.data.stats.rating === 'number' && json.data.stats.rating >= 0, 'average rating missing');
    assert(featuredTypes.size > 1, 'homepage featured listings are not a mix of property types');
  });

  let propertyId;
  let propertySlug;
  await check('property detail + reviews + similar', async () => {
    const { res, json } = await req('GET', '/properties?limit=1&category=rent&availability=available');
    assert(res.ok && json.data.length, 'no property');
    propertyId = json.data[0]._id;
    propertySlug = json.data[0].slug;
    const detail = await req('GET', `/properties/${propertySlug}`);
    assert(detail.res.ok && detail.json.data.property._id, 'detail failed');
    assert(Array.isArray(detail.json.data.similar), 'similar missing');
  });

  await check('map markers', async () => {
    const { res, json } = await req('GET', '/properties/map?city=Mumbai');
    assert(res.ok && json.data.length > 0, 'no markers');
    assert(Array.isArray(json.data[0].coordinates), 'coordinates missing');
  });

  await check('AI natural language search', async () => {
    const { res, json } = await req('POST', '/ai/search', { body: { query: '2 BHK under 60k in Mumbai for rent' } });
    assert(res.ok && json.data.filters.city === 'Mumbai', 'city not parsed');
    assert(json.data.filters.category === 'rent', 'category not parsed');
    assert(json.data.properties.length > 0, 'no AI results');
  });

  await check('PG filters cover all Indian states and UTs', async () => {
    const { res, json } = await req('GET', '/pg/filters');
    assert(res.ok && json.data.states.length === 36, `expected 36 states/UTs, got ${json.data.states?.length}`);
    assert(json.data.cities.length >= 45, 'expected nationwide city coverage');
    assert(json.data.source.provider === 'local', 'default PG source should be the labelled local catalog');
  });

  await check('PG catalog search with room and budget filters', async () => {
    const { res, json } = await req('GET', '/pg?city=Kochi&roomType=single&maxRent=30000&limit=5');
    assert(res.ok && json.data.count > 0, 'no PG results in Kochi');
    assert(json.data.listings.every((p) => p.type === 'pg'), 'non-PG listing leaked into PG results');
    assert(json.data.listings.every((p) => p.source === 'catalog'), 'catalog listings should be labelled');
  });

  await check('PG AI search interprets audience, city and budget', async () => {
    const { res, json } = await req('POST', '/pg/ai-search', { body: { query: 'girls PG for students in Kochi under 15000 with food' } });
    assert(res.ok && json.data.listings.length > 0, 'no AI PG results');
    assert(json.data.interpretation?.insight, 'missing Gemini/local PG explanation');
    assert(
      json.data.interpretation.filters.city === 'Kochi' || json.data.interpretation.filters.state === 'Kerala',
      'PG city/state not interpreted'
    );
    assert(json.data.interpretation.filters.genderPolicy === 'girls', 'PG gender not interpreted');
  });

  await check('AI chat + rent estimate', async () => {
    const chat = await req('POST', '/ai/chat', { body: { message: 'How do I pay my rent?' }, token: renter.accessToken });
    assert(chat.res.ok && chat.json.data.reply, 'chat failed');
    const est = await req('POST', '/ai/estimate-rent', { body: { city: 'Mumbai', type: 'apartment', area: 1100, bedrooms: 2, furnishing: 'semi_furnished' } });
    assert(est.res.ok && est.json.data.estimate > 0, 'estimate failed');
  });

  await check('customer favourites + AI recommendations', async () => {
    const fav = await req('GET', '/favorites', { token: customer.accessToken });
    assert(fav.res.ok && fav.json.data.length >= 3, 'favourites missing');
    const rec = await req('GET', '/ai/recommendations', { token: customer.accessToken });
    assert(rec.res.ok && rec.json.data.recommendations.length > 0, 'recommendations empty');
  });

  await check('customer can access lease endpoints after signing', async () => {
    const mine = await req('GET', '/rentals/my', { token: customer.accessToken });
    assert(mine.res.status === 200, `expected 200, got ${mine.res.status}: ${mine.json.message}`);
    const list = await req('GET', '/rentals?limit=5', { token: customer.accessToken });
    assert(list.res.status === 200, `expected 200, got ${list.res.status}: ${list.json.message}`);
  });

  await check('renter (customer) dashboard + active lease', async () => {
    const dash = await req('GET', '/dashboard', { token: renter.accessToken });
    assert(dash.res.ok && dash.json.data.cards.hasLease, 'renter dashboard has no lease');
    const mine = await req('GET', '/rentals/my', { token: renter.accessToken });
    assert(mine.res.ok && mine.json.data.rental, 'my rental failed');
    assert(mine.json.data.rental.paymentSchedule.length >= 6, 'schedule missing');
  });

  await check('owner dashboard + portfolio + reports', async () => {
    const dash = await req('GET', '/dashboard', { token: owner.accessToken });
    assert(dash.res.ok && dash.json.data.cards.totalProperties > 0, 'owner dashboard empty');
    const props = await req('GET', '/properties/mine', { token: owner.accessToken });
    assert(props.res.ok && props.json.data.length > 0, 'owner properties empty');
    const report = await req('GET', '/reports/income', { token: owner.accessToken });
    assert(report.res.ok && report.json.data.rows.length > 0, 'income report empty');
    assert(report.json.data.json?.fees === 0, 'income report shows fees');
    const csv = await req('GET', '/reports/income?format=csv', { token: owner.accessToken, raw: true });
    assert(csv.res.ok && csv.buffer.toString().includes('Receipt'), 'CSV export failed');
    const pdf = await req('GET', '/reports/occupancy?format=pdf', { token: owner.accessToken, raw: true });
    assert(pdf.res.ok && pdf.buffer.slice(0, 4).toString() === '%PDF', 'PDF export failed');
  });

  await check('agent dashboard + leads + appointments', async () => {
    const dash = await req('GET', '/dashboard', { token: agent.accessToken });
    assert(dash.res.ok && dash.json.data.cards.totalLeads > 0, 'agent leads empty');
    const leads = await req('GET', '/inquiries', { token: agent.accessToken });
    assert(leads.res.ok && leads.json.data.length > 0, 'inquiries empty');
    const appts = await req('GET', '/appointments', { token: agent.accessToken });
    assert(appts.res.ok, 'appointments failed');
  });

  await check('staff dashboard + assigned work orders', async () => {
    const dash = await req('GET', '/dashboard', { token: staff.accessToken });
    assert(dash.res.ok && dash.json.data.cards.assigned >= 1, 'staff work orders empty');
    const list = await req('GET', '/maintenance', { token: staff.accessToken });
    assert(list.res.ok && list.json.data.length >= 1, 'maintenance list empty');
  });

  await check('admin dashboard + analytics', async () => {
    const dash = await req('GET', '/dashboard', { token: admin.accessToken });
    assert(dash.res.ok && dash.json.data.cards.totalUsers >= 11, 'admin users wrong');
    assert(dash.json.data.cards.revenue > 0, 'admin revenue zero');
    assert(dash.json.data.charts.revenue.length === 12, 'revenue chart missing');
  });

  await check('admin users, settings, audit logs', async () => {
    const users = await req('GET', '/users?role=customer', { token: admin.accessToken });
    assert(users.res.ok && users.json.data.length >= 3, 'customer user list failed');
    assert(users.json.data.every((u) => u.role === 'customer'), 'non-customer leaked into customer list');
    const settings = await req('GET', '/admin/settings', { token: admin.accessToken });
    assert(settings.res.ok && settings.json.data.length > 0, 'settings empty');
    const feeSetting = settings.json.data.find((s) => s.key === 'platform.feePercent');
    assert(!feeSetting || Number(feeSetting.value) === 0, 'platform fee setting is not disabled');
    const logs = await req('GET', '/admin/audit-logs', { token: admin.accessToken });
    assert(logs.res.ok && logs.json.data.length > 0, 'audit logs empty');
    const paymentSettings = await req('GET', '/admin/payment-settings', { token: admin.accessToken });
    assert(paymentSettings.res.ok, 'payment settings failed');
    assert(Object.values(paymentSettings.json.data.fees || {}).every((fee) => fee === 0), 'payment settings report non-zero fees');
  });

  await check('admin permanently deletes a user', async () => {
    const email = `delete-${Date.now()}@propertyhub.dev`;
    const created = await req('POST', '/users/staff', {
      token: admin.accessToken,
      body: { name: 'Delete Me', email, password: PASSWORD },
    });
    assert(created.res.status === 201, `staff creation failed (${created.res.status})`);
    const id = created.json.data.user._id;
    const deleted = await req('DELETE', `/users/${id}`, { token: admin.accessToken });
    assert(deleted.res.ok && /deleted/i.test(deleted.json.message), `delete failed (${deleted.res.status})`);
    const missing = await req('GET', `/users/${id}`, { token: admin.accessToken });
    assert(missing.res.status === 404, `deleted user still visible (${missing.res.status})`);
    const hidden = await req('GET', '/users?q=deleted-user%40propertyhub.invalid', { token: admin.accessToken });
    assert(hidden.res.ok && hidden.json.data.length === 0, 'system placeholder leaked into user list');
  });

  await check('RBAC: customer blocked from admin APIs', async () => {
    const r = await req('GET', '/users', { token: renter.accessToken });
    assert(r.res.status === 403, `expected 403, got ${r.res.status}`);
  });

  await check('RBAC: staff blocked from creating properties', async () => {
    const r = await req('POST', '/properties', { token: staff.accessToken, body: { title: 'Should fail' } });
    assert(r.res.status === 403, `expected 403, got ${r.res.status}`);
  });

  await check('validation: invalid registration rejected', async () => {
    const r = await req('POST', '/auth/register', { body: { name: 'A', email: 'bad', password: 'short' } });
    assert(r.res.status === 422, `expected 422, got ${r.res.status}`);
  });

  await check('renter payments list + receipt and invoice PDFs', async () => {
    const payments = await req('GET', '/payments?status=paid', { token: renter.accessToken });
    assert(payments.res.ok && payments.json.data.length >= 2, 'payments missing');
    assert(payments.json.data.every((p) => Number(p.platformFee || 0) === 0), 'seeded payment has a platform fee');
    assert(payments.json.data.every((p) => p.gateway !== 'sandbox'), 'seeded payment uses the removed sandbox gateway');
    const receipt = await req('GET', `/payments/${payments.json.data[0]._id}/receipt`, { token: renter.accessToken, raw: true });
    assert(receipt.res.ok && receipt.buffer.slice(0, 4).toString() === '%PDF', 'receipt PDF failed');
    const invoice = await req('GET', `/payments/${payments.json.data[0]._id}/invoice`, { token: renter.accessToken, raw: true });
    assert(invoice.res.ok && invoice.buffer.slice(0, 4).toString() === '%PDF', 'invoice PDF failed');

    const allPayments = await req('GET', '/payments?limit=100', { token: admin.accessToken });
    assert(allPayments.res.ok && allPayments.json.data.every((p) => Number(p.platformFee || 0) === 0), 'payment ledger has a platform fee');
    assert(allPayments.json.data.every((p) => !/commission/i.test(p.description || '')), 'platform commission found in payment records');
  });

  await check('zero-fee purchases and payouts are role scoped', async () => {
    const ownerPayouts = await req('GET', '/payments/payouts', { token: owner.accessToken });
    assert(ownerPayouts.res.ok && Array.isArray(ownerPayouts.json.data), 'owner payouts failed');
    assert(ownerPayouts.json.data.every((p) => String(p.recipient?._id || p.recipient) === String(owner.user._id)), 'payout leaked to another owner');

    const staffPayouts = await req('GET', '/payments/payouts', { token: staff.accessToken });
    assert(staffPayouts.res.ok && staffPayouts.json.data.some((p) => p.recipientRole === 'staff'), 'staff payout missing');
    const outsiderPayouts = await req('GET', '/payments/payouts', { token: customer.accessToken });
    assert(outsiderPayouts.res.ok && outsiderPayouts.json.data.every((p) => String(p.recipient?._id || p.recipient) === String(customer.user._id)), 'payout leaked to an unrelated customer');

    const saleOwner = await login('priya@propertyhub.dev');
    const buyer = await login('customer2@propertyhub.dev');
    const saleOwnerPurchases = await req('GET', '/payments/purchases', { token: saleOwner.accessToken });
    assert(saleOwnerPurchases.res.ok && saleOwnerPurchases.json.data.length >= 1, 'seeded purchase missing for its owner');
    const buyerPurchases = await req('GET', '/payments/purchases', { token: buyer.accessToken });
    assert(buyerPurchases.res.ok && buyerPurchases.json.data.length >= 1, 'seeded purchase missing for its buyer');
    assert(buyerPurchases.json.data.every((d) => String(d.buyer?._id || d.buyer) === String(buyer.user._id)), 'purchase leaked to another buyer');
    const outsiderPurchases = await req('GET', '/payments/purchases', { token: customer.accessToken });
    assert(outsiderPurchases.res.ok && outsiderPurchases.json.data.every((d) => String(d.buyer?._id || d.buyer) === String(customer.user._id)), 'purchase leaked to an unrelated customer');

    const bookingPayments = await req('GET', '/payments?type=booking', { token: buyer.accessToken });
    assert(bookingPayments.res.ok && bookingPayments.json.data.some((p) => p.purchase && Number(p.platformFee || 0) === 0), 'zero-fee booking payment missing');
  });

  await check('agreement PDF download', async () => {
    const agreements = await req('GET', '/agreements', { token: renter.accessToken });
    assert(agreements.res.ok && agreements.json.data.length > 0, 'agreements missing');
    const pdf = await req('GET', `/agreements/${agreements.json.data[0]._id}/pdf`, { token: renter.accessToken, raw: true });
    assert(pdf.res.ok && pdf.buffer.slice(0, 4).toString() === '%PDF', 'agreement PDF failed');
  });

  await check('notifications + conversations', async () => {
    const notes = await req('GET', '/notifications', { token: renter.accessToken });
    assert(notes.res.ok && notes.json.data.length > 0, 'notifications empty');
    const convos = await req('GET', '/conversations', { token: renter.accessToken });
    assert(convos.res.ok && convos.json.data.length > 0, 'conversations empty');
    const msgs = await req('GET', `/conversations/${convos.json.data[0]._id}/messages`, { token: renter.accessToken });
    assert(msgs.res.ok && msgs.json.data.length > 0, 'messages empty');
  });

  await check('chat: sending to a listed conversation succeeds', async () => {
    const convos = await req('GET', '/conversations', { token: renter.accessToken });
    assert(convos.res.ok && convos.json.data.length > 0, 'conversations empty');
    const sent = await req('POST', `/conversations/${convos.json.data[0]._id}/messages`, {
      token: renter.accessToken,
      body: { text: 'Smoke test chat reply' },
    });
    assert(sent.res.status === 201, `send failed (${sent.res.status}): ${sent.json.message}`);
  });

  await check('application approval creates agreement', async () => {
    const [mine, existing] = await Promise.all([
      req('GET', '/properties/mine?limit=50', { token: owner.accessToken }),
      req('GET', '/applications?limit=50', { token: customer.accessToken }),
    ]);
    assert(mine.res.ok && existing.res.ok, 'lookup failed');
    const applied = new Set(existing.json.data.map((a) => String(a.property?._id || a.property)));
    const candidate = mine.json.data.find((p) => ['rent', 'commercial'].includes(p.category) && p.status === 'approved' && p.availability === 'available' && !applied.has(String(p._id)));
    assert(candidate, 'no available owner property for application');
    const created = await req('POST', '/applications', {
      token: customer.accessToken,
      body: {
        property: candidate._id,
        message: 'Smoke test application',
        moveInDate: new Date(Date.now() + 14 * 86400000).toISOString(),
        leaseTermMonths: 11,
        occupants: 1,
        employment: { employer: 'Smoke Co', jobTitle: 'Tester', monthlyIncome: 120000 },
      },
    });
    assert(created.res.status === 201, `application failed (${created.res.status}): ${created.json.message}`);
    const approved = await req('PATCH', `/applications/${created.json.data._id}/review`, {
      token: owner.accessToken,
      body: { status: 'approved' },
    });
    assert(approved.res.ok && approved.json.data.agreement?._id, `approval failed (${approved.res.status}): ${approved.json.message}`);
    const pdf = await req('GET', `/agreements/${approved.json.data.agreement._id}/pdf`, { token: owner.accessToken, raw: true });
    assert(pdf.res.ok && pdf.buffer.slice(0, 4).toString() === '%PDF', 'new agreement PDF failed');
  });

  await check('contact inquiry (public)', async () => {
    const r = await req('POST', '/inquiries', { body: { name: 'Smoke Tester', email: 'smoke@example.com', message: 'Testing the public contact endpoint end to end.', type: 'contact', subject: 'Smoke test' } });
    assert(r.res.status === 201, `expected 201, got ${r.res.status}: ${r.json.message}`);
  });

  console.log(`\nResult: ${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log(JSON.stringify(failures, null, 2));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
