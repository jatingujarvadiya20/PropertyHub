# PropertyHub API reference

Base URL: `http://localhost:5000` in development (or your deployed API origin, configured in the client as `VITE_API_URL`).

All endpoints below are prefixed with `/api`. The API speaks JSON, uses Bearer access tokens, and sends the refresh token as an httpOnly cookie named `ph_refresh` scoped to `/api/auth`.

---

## Conventions

### Success envelope

```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": {},
  "meta": { "total": 42, "page": 1, "limit": 20, "pages": 3, "hasNext": true }
}
```

List endpoints usually return `data` as an array and pagination details in `meta`. Some endpoints return `data` as an object (dashboards, detail views, reports, config).

### Error envelope

```json
{
  "success": false,
  "message": "Validation failed",
  "details": [
    { "field": "email", "message": "Enter a valid email" }
  ]
}
```

| Status | Meaning |
| --- | --- |
| `400` | Bad request / invalid business state |
| `401` | Missing, expired or invalid access token |
| `403` | Role or ownership guard failed |
| `404` | Resource not found |
| `409` | Conflict (duplicate, already used, invalid state) |
| `422` | Zod validation failed; see `details` |
| `429` | Rate limit exceeded |
| `503` | Required external integration is not configured |

### Authentication

Send the short-lived access token (~15 minutes) on protected requests:

```http
Authorization: Bearer <accessToken>
```

When it expires, call `POST /api/auth/refresh`. The browser client does this automatically with the `ph_refresh` cookie. `POST /api/auth/refresh` also accepts `{ "refreshToken": "..." }` for non-browser clients.

### Roles

Exactly five roles: `superadmin`, `owner`, `agent`, `customer`, `staff`. There is **no Tenant role**; legacy `tenant` user records are migrated to `customer` on boot. Internal fields named `tenant` on `Rental`, `RentalAgreement`, `MaintenanceRequest` and `Payment` mean the renter/customer and are not roles.

- `optionalAuth` — works anonymously, but uses the user when a token is present.
- `protect` — a valid, active, non-blocked user is required.
- `authorize(...roles)` — only listed roles may continue.
- `requireApproved` — owner/agent accounts must be approved by a super admin before business actions such as publishing listings.

### Pagination and filters

Most list endpoints accept `page` and `limit` (maximum `100`). Default limits vary by endpoint. Responses include `meta` with `total`, `page`, `limit`, `pages` and `hasNext`.

For property searches, `category=pg` is a virtual filter that matches `type=pg`; PG listings stay out of `category=rent` results and appear only in the PG section.

### Uploads

- `POST /api/uploads/images` — multipart field `images[]`, optional `folder`; image types only, up to 10 MB per file and 10 files.
- `POST /api/uploads/document` — multipart field `file`; PDF/image/Word documents, up to 15 MB and 5 files.
- `POST /api/uploads/video` — multipart field `video`; MP4/WebM/QuickTime, up to 60 MB.
- `GET /uploads/*` serves locally stored files when Cloudinary is not configured.

### Rate limits

Global limit defaults to 600 requests / 15 minutes. Auth endpoints use a stricter limit (the demo login button can trigger it after many rapid logins). AI endpoints use a separate limit (60 / window). In-memory limits reset when the server restarts.

---

## Health and integrations

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | public | `{ success, name, status, database, integrations, environment, timestamp }` |
| `GET` | `/api/auth/integrations` | public | Feature flags for email, Cloudinary, Razorpay, AI and maps plus `paymentMode: 'razorpay' \| 'unavailable'`. No sandbox simulator exists. |
| `GET` | `/api/config/maps` | public | `{ success, data: { enabled, key } }`. Returns the browser Maps key only while the importer switch is On; empty key otherwise. Never cached. |

Password-reset and verification emails use SMTP. The `email` integration flag reflects the SMTP configuration in `server/.env`; see [SMTP setup](SMTP.md).

---

## Auth

| Method | Path | Access | Body / query | Notes |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/register` | public | `name`, `email`, `password`, `role` (`owner\|agent\|customer`, default `customer`), `phone?`, `company?`, `licenseNumber?`, `acceptTerms?` | Returns `201`, `data: { accessToken, user, integrations, verificationRequired, devVerificationUrl? }`. Owners/agents start `approvalStatus: 'pending'`; no Tenant role or tenant profile is created. Sets refresh cookie. |
| `POST` | `/api/auth/login` | public | `{ email, password }` | Returns `data: { accessToken, user, integrations }` and sets refresh cookie. Blocked/deactivated accounts are rejected. |
| `POST` | `/api/auth/refresh` | public/cookie | `refreshToken?` | Rotates refresh cookie and returns a new access token. |
| `POST` | `/api/auth/logout` | `protect` | — | Clears refresh cookie. |
| `GET` | `/api/auth/me` | `protect` | — | `data: { user, integrations }`. |
| `GET` | `/api/auth/verify-email` | public | query `token` | Verifies an email address. |
| `POST` | `/api/auth/verify-email` | public | `{ token }` | JSON variant of the above. |
| `POST` | `/api/auth/resend-verification` | `protect` | — | Dev response includes `data.devVerificationUrl`. |
| `POST` | `/api/auth/forgot-password` | public | `{ email }` | Sends a 6-digit OTP valid for 10 minutes. Always returns a generic message. |
| `POST` | `/api/auth/verify-reset-otp` | public | `{ email, otp }` | Verifies the OTP without changing the password. Max 5 incorrect attempts per code. |
| `POST` | `/api/auth/reset-password` | public | `{ email, otp, password }` | Verifies the OTP again, sets `isEmailVerified` and clears the refresh cookie. |
| `PATCH` | `/api/auth/change-password` | `protect` | `{ currentPassword, newPassword }` | — |
| `PATCH` | `/api/auth/profile` | `protect` | `name?`, `phone?`, `bio?`, `avatar?`, `company?`, `licenseNumber?`, `experienceYears?`, `staffSkills?`, `address?`, `preferences?` | Returns updated `data.user`. |
| `POST` | `/api/auth/avatar` | `protect` | multipart `avatar` | Returns `data: { avatar: url }`. |

Example login:

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "owner@propertyhub.dev", "password": "PropertyHub@123" }
```

```json
{
  "success": true,
  "message": "Welcome back, Rohan!",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "user": { "_id": "...", "name": "Rohan Mehta", "role": "owner", "isApproved": true },
    "integrations": { "paymentMode": "razorpay" }
  }
}
```

---

## Users and directories

All user-management routes require `protect`.

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/users/directory/agents` | owner, agent, superadmin | Approved active agents. |
| `GET` | `/api/users/directory/customers` | owner, agent, superadmin | Every active, non-blocked PropertyHub customer, including newly registered accounts. |
| `GET` | `/api/users/directory/owners` | agent, superadmin | Approved active owners. |
| `GET` | `/api/users/directory/staff` | owner, agent, superadmin | Active maintenance staff. |
| `GET` | `/api/users/directory/all` | superadmin | All active, non-blocked members across every role (optional `role`, `page`, `limit`) for starting a conversation. Returns `name`, `phone`, `role`, `avatar`, `company`. |
| `GET` | `/api/users/directory/search?phone=9876543210` | all authenticated members | Finds an active member by mobile number (accepts spaces/`+91`; minimum 4 digits, max 20 results). Returns the same safe contact fields. |
| `GET` | `/api/users` | superadmin | Query `page`, `limit`, `role`, `approval`, `status`, `verified`, `q`. `meta.counts` contains role totals. |
| `POST` | `/api/users/staff` | superadmin | `{ name, email, phone?, password?, staffSkills?[] }`. Returns `data: { user, tempPassword? }`. |
| `GET` | `/api/users/:id` | superadmin | `data: { user, propertyCount }`. |
| `PATCH` | `/api/users/:id` | superadmin | Whitelist: `name`, `phone`, `role`, `approvalStatus`, `isActive`, `isBlocked`, `commissionRate`, `company`, `licenseNumber`, `staffSkills`, `bio`. `commissionRate` is the agent's separately agreed brokerage rate, not a platform fee. Self-block/deactivate is blocked. |
| `PATCH` | `/api/users/:id/approve` | superadmin | `{ note? }`; owner/agent only. Notifies user. |
| `PATCH` | `/api/users/:id/reject` | superadmin | `{ reason? }`. |
| `PATCH` | `/api/users/:id/block` | superadmin | `{ blocked: boolean }`. Cannot block self or another superadmin. |
| `DELETE` | `/api/users/:id` | superadmin | Permanent deletion. Cannot delete self, a superadmin, or the hidden system placeholder. Listings, leases and payment history are reassigned to a hidden `Deleted User` account; chats, favourites, notifications and reviews are removed. Emits `stats:updated` when approved reviews are removed. |

---

## Properties and marketplace

### Public / shared

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/properties` | `optionalAuth` | Filters: `scope=manage`, `status`, `category` (`sale`, `rent`, `pg`, `commercial`), `type`, `availability`, `city`, `owner`, `agent`, `featured`, `trending`, `bedrooms`, `bathrooms`, `furnishing`, `petFriendly`, `amenities` (comma separated), `minPrice`, `maxPrice`, `q`, `sort`, `bounds`, `lat`, `lng`, `radius`, `page`, `limit`. `category=pg` matches `type=pg`; `category=rent` excludes PG listings. Anonymous callers only see approved listings. Each row includes `coverImage` and `isFavorite`. |
| `GET` | `/api/properties/highlights` | public | `data: { featured, trending, recent, stats }`; `stats` includes live `properties`, `cities`, `activeRentals`, `rating` and `reviews` counts. |
| `GET` | `/api/properties/map` | public | Map markers; same filters as list, maximum 500. |
| `GET` | `/api/properties/mine` | owner, agent, superadmin | Own managed listings. |
| `GET` | `/api/properties/lease-options` | owner, agent, superadmin | Every available, non-archived property type for the lease form; not limited to the newest page or PG listings. |
| `GET` | `/api/properties/stats/owner` | owner, superadmin | `data: { total, occupied, available, pending, views }`; superadmin may pass `owner`. |
| `GET` | `/api/properties/google/status` | superadmin | Returns `{ configured, enabled, available, provider, label, note }`. `configured` is `true` only while the Maps key is active; `enabled` is the persistent On/Off switch; `available` is true only when both are true. |
| `PATCH` | `/api/properties/google/toggle` | superadmin | Body `{ enabled: boolean }`. **On** uncomments `GOOGLE_MAPS_API_KEY` in `server/.env` and enables imports; **Off** comments it out and blocks imports. `client/.env` is never modified, so Vite does not reload. The state is saved in `SystemSetting` as `googleImporter.enabled` and synced on boot. Returns the updated status. |
| `POST` | `/api/properties/google/import` | superadmin | Google Places (New) search → saved listings. Body: `{ query, city?, state?, type?, category?, limit?, publish? }`. Returns `{ searched, created, skipped, source, note }`. Deduplicates by Google place ID. Rejected with `400` when the switch is Off or the key is missing. |
| `GET` | `/api/properties/:idOrSlug` | `optionalAuth` | Accepts Mongo id or slug. `data: { property, reviews, similar, isFavorite, canManage }`. Increments views for non-owners. |
| `GET` | `/api/properties/:id/qr` | public | `data: { qrCode, propertyId, url }`. |

Sort values: `newest`, `oldest`, `price_asc`, `price_desc`, `area_desc`, `popular`, `rating`.

### Create and manage

Create/update require `protect` + owner/agent/superadmin + `requireApproved`. Management routes also verify ownership (`canManage`).

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/api/properties` | See body below. Owner/agent submissions become `pending`; superadmin can publish directly. `saveAsDraft: true` stores a draft. |
| `PUT` | `/api/properties/:id` | Partial update of the same fields; immutable fields are stripped. Non-admin edits of rejected listings return them to `pending`. |
| `PATCH` | `/api/properties/:id/status` | Publish a `draft`/`rejected` listing → `pending`. |
| `PATCH` | `/api/properties/:id/availability` | `{ availability: 'available'\|'occupied'\|'sold'\|'under_maintenance' }`. |
| `PATCH` | `/api/properties/:id/approve` | superadmin; `{ availability?, note? }`. Notifies owner/agent. |
| `PATCH` | `/api/properties/:id/reject` | superadmin; `{ reason }` required. |
| `DELETE` | `/api/properties/:id` | Soft archive; clears favorites. Fails if an active lease exists. |
| `POST` | `/api/properties/:id/images` | multipart `images[]`, up to 10 new files (20 total). |
| `DELETE` | `/api/properties/:id/images/:imageId` | Deletes the stored file and reassigns cover if needed. |

`POST /api/properties` body:

```json
{
  "title": "Sunlit 2 BHK in Powai",
  "description": "Lake-facing home with a balcony and parking.",
  "type": "apartment",
  "category": "rent",
  "rent": 55000,
  "deposit": 150000,
  "area": 980,
  "areaUnit": "sqft",
  "bedrooms": 2,
  "bathrooms": 2,
  "furnishing": "semi_furnished",
  "amenities": ["24x7 Security", "High-speed Internet"],
  "address": { "line1": "12 Lake Road", "city": "Mumbai", "state": "Maharashtra", "zip": "400076" },
  "location": { "type": "Point", "coordinates": [72.91, 19.12] },
  "images": [{ "url": "https://...", "isCover": true }]
}
```

For PG / co-living listings add `"type": "pg"`, `"category": "rent"` and:

```json
"pgDetails": {
  "roomType": "double",
  "genderPolicy": "girls",
  "food": "both",
  "idealFor": ["student"],
  "totalBeds": 30,
  "availableBeds": 4,
  "stayDuration": "monthly",
  "houseRules": "No smoking; 30-day notice."
}
```

Types: `apartment`, `house`, `villa`, `bungalow`, `plot`, `office`, `commercial`, `pg`. Categories: `sale`, `rent`, `commercial`. `nearby` item types include `school`, `college`, `workplace`, `hospital`, `transport`, `shopping`, `park`, `other`. An agent must include `owner`; an owner may only create listings under themselves.

Seeded catalog listings carry `source.provider: 'seed'`, `sourceLabel: 'Demo catalog listing'` and `verified: false`. A fresh seed publishes 204 listings across 36 states/UTs (46 in Gujarat) covering rent, sale, PG, apartment, house, villa, bungalow, plot, office and commercial. Public list and detail responses also include aggregate `rating` and `reviewCount` from approved star reviews; `GET /api/properties/:idOrSlug` returns the approved reviews array.

Imported listings carry `source.provider: 'google'`, `source.placeId`, `source.url`, `source.attribution` and `source.verified: false`, plus `priceOnRequest: true`. Google supplies place names, addresses, coordinates and photos — not verified rent, room configuration or current availability. Public cards and detail pages display the provenance label. Without an API key the endpoint returns a clear `400` instead of fabricating results.

### PG / co-living (nationwide)

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/pg/filters` | public | `data: { states, cities, roomTypes, genderPolicies, foodOptions, audiences, furnishings, source, aiEnabled }`. Lists all 36 Indian states/union territories with supported cities. |
| `GET` | `/api/pg` | `optionalAuth` | Filters: `q`, `state`, `city`, `roomType`, `genderPolicy` (or `gender`), `food`, `idealFor` (comma separated), `furnishing`, `minRent`, `maxRent`, `amenities`, `availability`, `source=catalog\|live\|all`, `sort`, `page`, `limit`. Returns `data: { listings, count, catalogueCount, cities, live, meta, provider }`. |
| `POST` | `/api/pg/ai-search` | `optionalAuth`, `aiLimiter` | Body `{ query }` (≥3 chars); existing filters may be passed as query params. Gemini extracts city, room sharing, gender, food, audience, budget and amenities, then returns matched listings plus `interpretation: { filters, insight, provider }`. |

The seed includes 120 women-only PG listings (`pgDetails.genderPolicy: 'girls'`): 72 across six Gujarat cities and at least one in every other state/UT. Use `genderPolicy=girls` with optional `state` or `city` to browse them; ProHub Bot also resolves phrases such as "girls PG in Ahmedabad" to this filter. `npm run seed:girls-pg` adds the same set idempotently without wiping an existing database.

Every catalogue listing carries `source: 'catalog'`, `sourceLabel: 'Demo catalog listing'` and `verified: false` so demo data is never presented as live inventory. When `PG_LIVE_PROVIDER` is configured, live results are merged first with `source: 'google-places'` or `'live-provider'` and keep `verified: false` unless the provider explicitly verifies them. If the live provider fails, the API returns a `live.error` message and still serves the catalogue.

`PG_LIVE_PROVIDER=local` (default) uses seeded MongoDB listings across India. `google` uses the Google Places (New) `searchText` endpoint with `GOOGLE_MAPS_API_KEY`. `http` POSTs `{ query, city, state, lat, lng, radiusKm, filters }` to `PG_PROVIDER_URL` with an optional `Bearer PG_PROVIDER_KEY` and expects `{ results: [...] }`. Gemini interprets the query and explains matches in every mode; it does not itself fetch inventory.

### Favorites and compare

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/favorites` | customer, owner, agent, superadmin | Populated property previews. |
| `GET` | `/api/favorites/ids` | same | `data: [propertyId, ...]`. |
| `POST` | `/api/favorites/:propertyId` | same | Toggle; `201 { isFavorite: true }` or `200 { isFavorite: false }`. |
| `DELETE` | `/api/favorites/:propertyId` | same | `{ isFavorite: false }`. |

Compare is performed client-side from the marketplace tray; `POST /api/ai/compare` adds scoring and AI narrative when configured.

---

## Inquiries and visits

### Inquiries

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/inquiries` | `optionalAuth` | `{ property?, name, email, phone?, message (≥10 chars), type?, subject?, budget? }`. `property` required unless `type: 'contact'`. Types: `info`, `visit`, `callback`, `offer`, `contact`. Notifies owner/agent or admins. |
| `GET` | `/api/inquiries/agents/list` | owner, superadmin | Approved agents for assignment. |
| `GET` | `/api/inquiries` | `protect` | Query `status`, `type`, `q`, `page`, `limit`; results are role-scoped. |
| `GET` | `/api/inquiries/:id` | `protect` | Access-checked, marks read for staff. |
| `PATCH` | `/api/inquiries/:id/status` | owner, agent, superadmin | `{ status: 'new'\|'contacted'\|'qualified'\|'converted'\|'closed'\|'spam' }`. |
| `POST` | `/api/inquiries/:id/respond` | owner, agent, superadmin | `{ message }`; `new` → `contacted`. |
| `PATCH` | `/api/inquiries/:id/assign` | owner, superadmin | `{ agentId }`. |

### Appointments

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/appointments` | customer | `{ property, scheduledAt, durationMinutes?, mode, notes? }`. `scheduledAt` must be in the future; `durationMinutes` 15–240 (default 30); modes `in_person`, `video`, `phone`. Duplicate slots are rejected. |
| `GET` | `/api/appointments` | `protect` | Query `status`, `upcoming=true`, `page`, `limit`; role-scoped. There is no `GET /api/appointments/:id`. |
| `PATCH` | `/api/appointments/:id/status` | participant, host, superadmin | `{ status: 'confirmed'\|'completed'\|'cancelled'\|'no_show', reason? }`. |
| `PATCH` | `/api/appointments/:id/reschedule` | host, superadmin | `{ scheduledAt, reason? }`; resets status to `pending`. |
| `DELETE` | `/api/appointments/:id` | superadmin | Hard delete. |

---

## Rentals, applications and agreements

### Rental applications

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/applications` | customer | `{ property, message?, moveInDate?, leaseTermMonths?, occupants?, employment? }`. Property must be approved, available, rental/commercial and not the applicant's own; no active duplicate. |
| `GET` | `/api/applications` | customer, owner, agent, superadmin | Query `status`, `page`, `limit`; role-scoped. |
| `GET` | `/api/applications/:id` | same | Populates property, applicant, owner, agent and agreement. |
| `PATCH` | `/api/applications/:id/review` | owner, agent, superadmin | `{ status: 'under_review'\|'approved'\|'rejected', note? }`. Approval creates an agreement. |
| `POST` | `/api/applications/:id/withdraw` | customer | Blocked once approved/withdrawn. |

Approving an application creates an agreement with status `pending_owner`.

### Agreements

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/agreements` | owner, superadmin | `application?` **or** `property?` + `tenant?`/`tenantEmail?`, plus `startDate`, `endDate`, `monthlyRent`, `securityDeposit?`, `dueDay?`, `noticePeriodDays?`, `rentEscalationPercent?`, `terms?`, `clauses?`. |
| `GET` | `/api/agreements` | owner, agent, customer, superadmin | Query `status`, `page`, `limit`; scoped to owner/customer (superadmin sees all). |
| `GET` | `/api/agreements/:id` | signing parties, agent, superadmin | Populated detail; ownership is checked in the controller. |
| `PATCH` | `/api/agreements/:id` | owner, superadmin | Partial term update; increments `version`, resets to `pending_owner`; blocked after the customer/renter signature. |
| `POST` | `/api/agreements/:id/sign` | owner or customer (renter) user | `{ accepted: true, name? }`. Records IP/user agent. Both signatures activate the lease and return `{ agreement, rental }`. |
| `POST` | `/api/agreements/:id/reject` | owner, customer, superadmin | `{ reason? }`. |
| `POST` | `/api/agreements/:id/terminate` | owner, superadmin | `{ reason? }`; terminates the rental, waives pending dues and frees the property. |
| `GET` | `/api/agreements/:id/pdf` | signing parties, agent, superadmin | Streams `application/pdf` as `<agreementNumber>.pdf`. |

Signature flow:

```http
POST /api/agreements/AGR_ID/sign
Authorization: Bearer <token>
Content-Type: application/json

{ "accepted": true, "name": "Rohan Mehta" }
```

### Leases

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/rentals` | customer, owner, agent, superadmin | Query `status`, `page`, `limit`; overdue statuses are auto-applied. Customers see leases where they are the renter after signing an agreement. |
| `GET` | `/api/rentals/my` | customer | `data: { rental, payments, maintenance, nextDue }` or `data: null` with `message`. |
| `POST` | `/api/rentals` | owner, superadmin | `{ property, tenant, startDate, endDate, rentAmount?, depositAmount?, dueDay? }`; `tenant` must be an active PropertyHub customer and creates an active lease and schedule. |
| `GET` | `/api/rentals/:id` | customer, owner, agent, superadmin | `data: { rental, payments, maintenance }`. |
| `PATCH` | `/api/rentals/:id` | owner, superadmin | `dueDay`, `lateFeeConfig`, `notes`, `maintenanceCharge`. |
| `POST` | `/api/rentals/:id/terminate` | owner, superadmin | `{ reason? }`. Closes the lease without waiving pending or overdue rent; dues stay payable and late fees stop accruing. |
| `GET` | `/api/rentals/:id/cancellation-quote` | customer | Settlement preview: outstanding dues, held deposit, eligibility date and refund amount. The refund is `0` while any rent is due. |
| `POST` | `/api/rentals/:id/cancel` | customer | `{ reason }` (10+ chars). Allowed only after the monthly due date and agreed notice period. Closes the lease without waiving dues. Refunds the available deposit through Razorpay only when all dues are clear; otherwise the deposit stays held. |
| `POST` | `/api/rentals/:id/release-deposit` | customer | Releases the held deposit after a customer-cancelled lease has its dues cleared. |
| `POST` | `/api/rentals/:id/renew` | owner, superadmin | `{ endDate?, rentAmount? }`; extends the schedule and agreement. |
| `POST` | `/api/rentals/:id/refund-deposit` | owner, superadmin | `{ amount, deductions?, notes? }`; blocked while rent dues remain. Refunds settled security-deposit payments through Razorpay when available and reconciles `Payment.refund`, `Payment.status` and a `refund` transaction. |
| `GET` | `/api/rentals/:id/schedule` | customer, owner, agent, superadmin | `data: paymentSchedule`, `summary: { outstanding, isOverdue }`. |
| `GET` | `/api/rentals/:id/receipts` | same | Paid and refunded payments sorted by `paidAt`. All records are zero-fee. |

---

## Payments

Payments use **real Razorpay only**. There is no sandbox simulator, no simulated success, and no platform fee, subscription, listing fee, commission or deduction. `platformFee` is always `0`, and receipts/invoices explicitly state that nothing was deducted. Offline (cash/bank transfer/UPI/cheque) payments use `gateway: 'manual'`.

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/payments/config` | public | `{ enabled, keyId, mode: 'razorpay'\|'unavailable', currency, notice, liveKeyBlocked, webhookConfigured }`. When unavailable, `enabled: false`, `keyId: null`, and the notice says simulated success is disabled. Only the public key id is ever exposed. |
| `POST` | `/api/payments/webhook` | Razorpay signature | Raw JSON body plus `x-razorpay-signature`, verified with `RAZORPAY_WEBHOOK_SECRET`. Handles `payment.captured`, `payment.failed`, `payment.refunded`, `payout.processed` and `payout.failed`. Settled, failed and refunded payments emit `payment:updated` over Socket.IO so dashboards refresh automatically. Returns `400` for a missing secret or bad signature; no fake signatures are accepted. |
| `POST` | `/api/payments/order` | customer, owner (maintenance), superadmin | Creates a Payment and a **real** Razorpay order. Returns HTTP `503` with a clear configuration error if test keys are missing or live keys are blocked. |
| `POST` | `/api/payments/payment-link` | superadmin | Sends a real Razorpay payment link to an active, unblocked PropertyHub member found by mobile number. The selected user must match the entered number and be allowed to pay the chosen type. Returns `{ payment, link, recipient }`; returns `503` when the gateway is unconfigured. |
| `POST` | `/api/payments/verify` | payer, superadmin | `{ paymentId, razorpay_order_id, razorpay_payment_id, razorpay_signature }`. Verifies the real Razorpay HMAC; simulated signatures no longer work. |
| `POST` | `/api/payments/manual` | owner, superadmin | Records an offline payment: `{ rentalId, scheduleItemId?, type, amount, method, notes?, paidAt? }`. Gateway is `manual`, fee is `0`. |
| `GET` | `/api/payments` | `protect` | Query `status`, `type`, `q` (receipt number), `from`, `to`, `page`, `limit`. Superadmin sees every payment. Customers see only payments where they are `user`/`payer`; staff see only payments where they are `payer`/recipient; owners and agents see only payments where they are a party. Owning a property does not expose another user's payment history. |
| `GET` | `/api/payments/:id` | payment parties, superadmin | Payment detail. Property/rental ownership alone no longer grants access. |
| `POST` | `/api/payments/:id/refund` | owner, staff, superadmin | `{ amount?, reason? }`; gateway refunds use Razorpay, offline payments are recorded without moving gateway money. |
| `GET` | `/api/payments/:id/receipt` | payment parties, superadmin | Streams `application/pdf` as `<receiptNumber>.pdf`; only paid/refunded/partially refunded payments. |
| `GET` | `/api/payments/:id/invoice` | payment parties, superadmin | Streams a tax-style invoice PDF as `INV-<receiptNumber>.pdf`; shows zero fee/commission. |
| `POST` | `/api/payments/:id/dispute` | payer, recipient, superadmin | `{ reason }`; opens a dispute without moving money. |
| `GET` | `/api/payments/disputes` | `protect` | Open/under-review disputes; non-admins see only their own. |
| `POST` | `/api/payments/:id/dispute/resolve` | superadmin | `{ status: 'resolved', resolution }`. |
| `GET` | `/api/payments/purchases` | `protect` | Sale deals scoped to buyer/owner/agent; superadmin sees all. |
| `POST` | `/api/payments/purchases` | owner, agent, superadmin | Creates a purchase plan with booking amount and brokerage fields. |
| `GET` | `/api/payments/purchases/:id` | parties, superadmin | Purchase detail with installments. |
| `POST` | `/api/payments/purchases/:id/installments` | owner, superadmin | Adds an installment to a purchase plan. |
| `GET` | `/api/payments/payouts` | `protect` | Owner/agent/staff see only payouts where they are the recipient; superadmin sees all. |
| `POST` | `/api/payments/payouts` | `protect` | Requests a payout (`sourceType: rent\|sale\|maintenance\|brokerage\|refund_adjustment`); no money moves until approved. |
| `POST` | `/api/payments/payouts/:id/approve` | superadmin | Approves and initiates a real Razorpay payout using a verified fund account. |
| `GET` | `/api/admin/payment-settings` | superadmin | Gateway status and `fees: { platform: 0, subscription: 0, listing: 0, commission: 0, hidden: 0 }`; secrets are never returned. |

Payment `type`: `rent`, `security_deposit`, `booking`, `purchase_installment`, `service_charge`, `late_fee`, `maintenance`.
Payment `method`: `razorpay`, `cash`, `bank_transfer`, `upi`, `cheque`. Gateway is `razorpay` or `manual`; `sandbox` is no longer valid.

`POST /api/payments/order` body:

```json
{
  "type": "rent",
  "rentalId": "RENTAL_ID",
  "scheduleItemId": "SCHEDULE_ITEM_ID",
  "description": "November rent"
}
```

For a sale deal use `type: 'booking'` or `'purchase_installment'` with `purchaseId` (and `installmentId` for installments); for a service payment use `type: 'maintenance'` with `recipientId` and `amount`. Amounts for rent, deposits, booking and installments are derived server-side. A successful response has `data: { payment, order, keyId, mode: 'razorpay', prefill, notice }`.

Gateway setup: set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to **test keys** in `server/.env`, plus `RAZORPAY_WEBHOOK_SECRET` for webhook verification. Live keys are ignored unless `ALLOW_LIVE_RAZORPAY=true` is set deliberately. Never put keys or webhook secrets in documentation, client code or logs. Without usable keys, `GET /api/payments/config` reports `mode: 'unavailable'`, `enabled: false`, and `POST /api/payments/order` returns `503` with a configuration message; the client must show that error rather than a fake success. Brokerage on a purchase is a separately agreed agent payout (`Payout.sourceType: 'brokerage'`), never a platform commission.

---

## Maintenance

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/maintenance` | customer, owner, superadmin | `{ property, title, description, category, priority, images?, deadline? }`. Customers need an active rental on the property (`MaintenanceRequest.tenant` is the renter's user id). Categories `plumbing`, `electrical`, `appliance`, `structural`, `cleaning`, `hvac`, `pest_control`, `other`; priorities `low`, `medium`, `high`, `urgent`. |
| `GET` | `/api/maintenance` | customer, owner, agent, staff, superadmin | Query `status`, `priority`, `q`, `page`, `limit`; role-scoped. |
| `GET` | `/api/maintenance/staff/list` | owner, agent, superadmin | Active staff directory. |
| `GET` | `/api/maintenance/:id` | customer (renter), owner, assigned staff, superadmin | Work-order detail. |
| `PATCH` | `/api/maintenance/:id/assign` | owner, superadmin | `{ staffId, deadline? }`; status becomes `assigned`. |
| `PATCH` | `/api/maintenance/:id/status` | owner, staff, superadmin | `{ status: 'assigned'\|'in_progress'\|'completed'\|'rejected'\|'cancelled', note?, resolutionNotes?, completionImages?, cost? }`. Completion sets `ownerApproval: 'pending'`. |
| `PATCH` | `/api/maintenance/:id/approve` | owner, superadmin | `{ approved: boolean, note? }`. Rejection returns the job to `in_progress`. |
| `POST` | `/api/maintenance/:id/feedback` | customer (renter) | `{ rating, feedback? }`; requires completed work. |

---

## Messages, notifications and reviews

### Conversations

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/conversations` | `protect` | `data` rows include `unread` and `otherUser`; `meta.unread` is the total unread count. |
| `GET` | `/api/conversations/unread-count` | `protect` | `data: { unread }`. |
| `POST` | `/api/conversations` | `protect` | `{ userId, propertyId?, subject? }`; reuses an existing 1:1 conversation. |
| `GET` | `/api/conversations/:id/messages` | participant | Query `page`, `limit` (default 50); messages returned oldest-first. |
| `POST` | `/api/conversations/:id/messages` | participant | `{ text (1–4000), attachments? [{ url, name?, type? }] }`; emits socket events and notifications. |
| `PATCH` | `/api/conversations/:id/read` | participant | Marks the conversation read. |

### Notifications

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | `protect` | Query `unread=true`, `type`, `page`, `limit` (default 30); `meta.unread`. |
| `GET` | `/api/notifications/unread-count` | `protect` | `data: { unread }`. |
| `PATCH` | `/api/notifications/read-all` | `protect` | `data: { modified }`. |
| `DELETE` | `/api/notifications/clear-read` | `protect` | Deletes read notifications. |
| `PATCH` | `/api/notifications/:id/read` | owner | `404` if missing/not owned. |
| `DELETE` | `/api/notifications/:id` | owner | Deletes one notification. |

### Reviews

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/reviews/property/:propertyId` | public | Approved reviews only; `page`, `limit`. |
| `POST` | `/api/reviews` | `protect` | `{ property, rating (1–5), title?, comment (5–2000) }`. One per user/property; verified renters (customers with a lease) auto-approved, otherwise `pending`. |
| `GET` | `/api/reviews/mine` | `protect` | Own reviews with property previews. |
| `GET` | `/api/reviews/admin/list` | superadmin | Query `status`, `page`, `limit`. |
| `PATCH` | `/api/reviews/:id/moderate` | superadmin | `{ status: 'approved'\|'rejected', note? }`; recalculates property rating. |

Reviews use a 1–5 star scale. Only approved reviews count toward the property's public `rating` and `reviewCount`; verified renters publish immediately and all other visitors enter the super-admin moderation queue. The internal `isVerifiedTenant` flag means "verified renter", not a user role.

---

## Dashboard, reports and admin

### Dashboard

`GET /api/dashboard` — `protect`. Response varies by role:

```json
{
  "success": true,
  "data": {
    "role": "owner",
    "cards": [],
    "charts": {},
    "recent": {},
    "alerts": [],
    "generatedAt": "2026-11-27T12:00:00.000Z"
  }
}
```

- **superadmin** — platform totals, users by role, properties, revenue, refunds, payouts, pending approvals, occupancy, 12-month revenue charts, properties by status/type/city, recent payments/users/audit logs and alerts. Fees are always zero.
- **owner** — rent roll, collected/outstanding, occupancy, portfolio, applications, maintenance, inquiries, appointments, 6-month income and portfolio charts.
- **agent** — listings, leads, conversion, separately agreed brokerage payouts, visits, applications and lead chart. No platform commission is deducted.
- **customer** — favorites, applications, inquiries, visits, recent activity, and (when named on a lease) lease, dues, paid year, maintenance and payment chart.
- **staff** — assigned/in-progress/completed/urgent jobs, rating, workload chart and recent work orders.

### Reports

`GET /api/reports/:type` — `protect` + owner/agent/superadmin.

Types: `income`, `occupancy`, `customer-payments`, `tenant-payments` (legacy name for customer payments), `brokerage`, `agent-performance`, `property-performance`.

`income` reports `fees: 0` in JSON and "Platform fees / deductions: ₹0" in summaries. `brokerage` reports separately agreed agent payouts on purchase deals; it is **not** a platform commission or a deduction from any payment. Query: `from`, `to` (ISO dates; default last 12 months to now), `format=json|csv|pdf`.

JSON response:

```json
{
  "success": true,
  "data": {
    "title": "Rental Income Report",
    "subtitle": "01 Dec 2025 – 27 Nov 2026",
    "columns": [{ "key": "date", "label": "Date", "weight": 1 }],
    "rows": [{ "date": "2026-11-01", "amount": "₹85,000" }],
    "summary": [
      { "label": "Total collected", "value": "₹8,50,000" },
      { "label": "Platform fees / deductions", "value": "₹0" }
    ],
    "json": { "total": 850000, "fees": 0 }
  }
}
```

CSV and PDF responses are streamed as attachments named `propertyhub-<type>-<timestamp>.csv` / `.pdf`. Reports are generated from live MongoDB records.

### Admin settings and audit

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/admin/settings/public` | public | `no-store`. Global site details plus `maintenance` status. Never returns secret keys or the full admin configuration. |
| `GET` | `/api/admin/settings` | superadmin | All settings sorted by group/key. Also applies expired maintenance auto-off before responding. |
| `PUT` | `/api/admin/settings` | superadmin | `{ settings: [{ key, value, description?, group? }] }`; upserts by key. Validates public site details and the maintenance window. |
| `GET` | `/api/admin/payment-settings` | superadmin | Razorpay status (masked key id, `mode`, `webhookConfigured`, `allowLive`) and `fees` all zero. Never returns secrets. |
| `GET` | `/api/admin/audit-logs` | superadmin | Query `action`, `entity`, `actor`, `status`, `from`, `to`, `page`, `limit` (default 30). Actor is populated with `name`, `email`, `role`. |

`GET /api/admin/settings/public` returns:

```json
{
  "success": true,
  "data": {
    "site.name": "PropertyHub",
    "site.tagline": "Smart Real Estate & Rental Ecosystem",
    "site.description": "A smarter way to buy, rent and manage property.",
    "site.copyright": "PropertyHub Technologies Pvt. Ltd. All rights reserved.",
    "contact.email": "hello@propertyhub.dev",
    "contact.phone": "+91 22 4000 1200",
    "contact.address": "Level 6, One BKC, Mumbai 400051",
    "contact.hours": "Mon–Sat, 9:00–19:00 IST",
    "rent.graceDays": 5,
    "maintenance": {
      "enabled": false,
      "active": false,
      "startsAt": null,
      "endsAt": null,
      "message": "We are performing scheduled maintenance. Service will resume shortly.",
      "autoOff": true,
      "autoClosedAt": null,
      "secondsRemaining": 0
    }
  }
}
```

The client applies these public values to the logo, page title, meta description, home/about/auth copy, footer and contact details. After a Super Admin saves changes, a `propertyhub:site-settings-changed` window event refreshes the current tab and a `propertyhub.siteSettingsVersion` storage-key update refreshes other open tabs.

#### Site maintenance window

Site maintenance is a **Super Admin-only** feature. Other roles cannot read the full settings list or write any setting; the API guards both settings routes with `protect` + `authorize('superadmin')`. Visitors only receive the public status needed to show the maintenance screen.

Write these keys with `PUT /api/admin/settings`:

| Key | Type | Notes |
| --- | --- | --- |
| `siteMaintenance.enabled` | boolean | Turns the window on/off. |
| `siteMaintenance.date` | `YYYY-MM-DD` | Calendar date in Asia/Kolkata. |
| `siteMaintenance.startTime` | `HH:mm` | 24-hour IST start time. |
| `siteMaintenance.endTime` | `HH:mm` | 24-hour IST end time; must be after start and in the future when enabling. |
| `siteMaintenance.message` | string | Notice shown while maintenance is active. |
| `siteMaintenance.autoClosedAt` | string | Server-managed; do not edit. |

While `active` (`start ≤ now < end`) non-superadmin users see a full-screen maintenance notice with a live countdown and no marketplace navigation, property buttons or ProHub Bot widget; the only action is **Super Admin sign in**. The sign-in, forgot-password, reset-password and verify-email routes stay reachable so a Super Admin who is logged out can authenticate and turn maintenance off. All other `/api/*` requests from non-superadmins are rejected with HTTP `503` by a server-side gate, so direct API calls cannot bypass the closed site; the public settings, health, maps-config, `me` and `logout` routes and the Razorpay webhook remain reachable. Requests carrying a valid Super Admin access token keep full API access. Once signed in, the Super Admin sees an amber banner with a **Manage** link and can turn maintenance off from **Dashboard → Settings**. The server checks expiry on boot, every public/admin settings read, every gated API request, and once per minute via cron. When the end time passes it sets `siteMaintenance.enabled=false`, records `siteMaintenance.autoClosedAt`, writes an `admin.site_maintenance_auto_ended` audit entry, and the client refreshes automatically. Invalid or already-ended windows are rejected with HTTP `400` when enabling.

---

## AI assistant

All AI routes use `aiLimiter` and fall back to deterministic local logic when no AI key is configured. Set `GEMINI_API_KEY` (optionally `GEMINI_API_KEYS` with comma-separated extra keys for quota rotation) and/or `OPENAI_API_KEY`. `AI_PROVIDER=auto` prefers Gemini when available and falls back to the other provider, then to local logic. `AI_TIMEOUT_MS` (default `12000`) caps each provider request so a slow model falls back quickly. Responses include `provider: 'gemini' | 'openai' | 'local-fallback'` (estimates append `+local-engine`) and, where relevant, `aiEnabled`.

| Method | Path | Access | Body / query | Notes |
| --- | --- | --- | --- | --- |
| `POST` | `/api/ai/search` | `optionalAuth` | `{ query }` or query `q` (≥2 chars) | `data: { query, filters, provider, count, properties, interpretation }`. |
| `POST` | `/api/ai/chat` | `optionalAuth` | `{ message, history? [{ role, content }] }` | `data: { reply, provider, suggestions, properties, filters, searchIntent, aiEnabled }`. Powers the global floating **ProHub Bot** widget on every page and the `/dashboard/assistant` workspace; `properties` contains clickable listing matches. |
| `GET` | `/api/ai/recommendations` | `protect` | — | Uses favorites/rental preferences. `data: { recommendations, basis }`. |
| `POST` | `/api/ai/estimate-rent` | `optionalAuth` | `{ city, type?, area, bedrooms?, furnishing?, amenities? }` | `data: { estimate, range, monthly, deposit, confidence, factors, note, provider, comparables }`. |
| `POST` | `/api/ai/compare` | `optionalAuth` | `{ ids: [2–4 approved property IDs] }` | `data: { properties, metrics, narrative, aiEnabled }`. |
| `GET` | `/api/ai/budget` | `optionalAuth` | `budget` (required), `category=rent\|sale`, `city?`, `bedrooms?` | `data: { budget, category, properties, suggestedCities, insight }`. |

`POST /api/ai/chat` is grounded in the application's own data: the controller parses the message for property intent (city, BHK, budget, PG room type), queries approved MongoDB listings (via the PG search service when a PG is requested), and supplies those records to the language model. `searchIntent` reports whether the message was treated as a property search, `filters` contains the parsed criteria, and `properties` holds up to four clickable matches for the widget. When the model replies with denial language such as "I don't have access to live inventory", the server discards it and returns the deterministic reply built from the same database results instead.

---

## Realtime events (Socket.IO)

Connect to the same server origin with the access token:

```js
io('http://localhost:5000', {
  auth: { token: accessToken },
  transports: ['websocket', 'polling'],
});
```

Public pages may connect without `auth` to receive only `stats:updated`; chat events still require a valid token.

Authenticated sockets join `user:<userId>` and `role:<role>` (for example `role:superadmin`). Every socket joins the `public` room. The server emits `connected` with `{ user: null }` for guests.

| Direction | Event | Payload / notes |
| --- | --- | --- |
| client → server | `conversation:join` | `conversationId` — join the room. |
| client → server | `message:send` | `{ conversationId, text, attachments? }` |
| client → server | `typing:start` / `typing:stop` | `conversationId` |
| client → server | `conversation:read` | `conversationId` |
| server → client | `conversation:joined` | `conversationId` |
| server → client | `message:new` | `{ conversationId, message }` |
| server → client | `typing:start` / `typing:stop` | `{ conversationId, user }` |
| server → client | `conversation:read` | `{ conversationId, user }` |
| server → client | `notification:new` | Notification document |
| server → client | `payment:updated` | `{ paymentId, receiptNumber, status, type, amount, gateway, method, linkId, paidAt, refundAmount }` — emitted when a payment link is sent, a Razorpay payment is captured/failed, or a refund is processed. Dashboard and Payments pages refetch silently on this event; HTTP remains the source of truth. |
| server → client | `stats:updated` | `{ reason, at }` — emitted to the `public` room when a listing, lease or review changes. The homepage silently reloads `/api/properties/highlights` so verified listings, cities, active leases and average rating move without a page refresh. |

HTTP remains the source of truth: send messages through `POST /api/conversations/:id/messages`; socket events are for live delivery presence, typing indicators, payment state changes and public counters.

---

## Static files and SPA fallback

- `GET /uploads/*` — publicly serves local uploads with a 7-day cache when Cloudinary is not configured.
- In production only, non-API, non-upload GET requests fall back to `client/dist/index.html` so React Router deep links work.
- Unknown `/api/*` routes return a JSON `404`.
