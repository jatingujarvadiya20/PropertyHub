# PropertyHub — Smart Real Estate & Rental Ecosystem

A full-stack MERN application for renting and buying property across India, with role-specific dashboards, verified listings, a nationwide PG / co-living section, Gemini-assisted PG search, rental agreements, e-signatures, payments, maintenance workflows, chat, analytics and AI assistance.

> **Demo project.** All demo credentials below are development-only. Do not reuse them in production. Optional integrations label their fallbacks clearly, but **payments are not simulated**: Razorpay test keys and a webhook secret are required for live checkout, and the API returns HTTP `503` with a clear configuration error when they are missing.

Live Demo Of This Project Is Mention Below

---

## Contents

- [Quick start](#quick-start)
- [Tech stack](#tech-stack)
- [Demo accounts](#demo-accounts)
- [Configuration & fallbacks](#configuration--fallbacks)
- [Role capabilities](#role-capabilities)
- [End-to-end workflows](#end-to-end-workflows)
- [Global ProHub Bot assistant](#global-prohub-bot-assistant)
- [Reviews and star ratings](#reviews-and-star-ratings)
- [Site details and timed maintenance](#site-details-and-timed-maintenance)
- [Nationwide catalog](#nationwide-catalog)
- [Importing real Google places](#importing-real-google-places)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Testing](#testing)
- [Deployment](#deployment)
- [API documentation](#api-documentation)
- [Troubleshooting](#troubleshooting)
-  [LiveDemo](https://propertyhub-ipx7.onrender.com/)

---

## Quick start

### Prerequisites

- Node.js 18+ (Node 20 LTS recommended)
- npm 9+
- MongoDB 6+ running locally **or** a MongoDB Atlas connection string

### Install & run

```bash
# from the repository root
npm run install:all
npm run seed          # create demo users, listings, leases, payments, etc.
npm run dev           # API on :5000, Vite on :5173
```

Open <http://localhost:5173>. The client proxies `/api` to the Express server via `client/vite.config.js`.

If you prefer separate terminals:

```bash
npm --prefix server run dev
npm --prefix client run dev
```

Production-style local run:

```bash
npm run build
npm start             # serves the built client + API from Express on :5000
```

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Client | React 18, Vite 6, JavaScript, React Router 6, Tailwind CSS 3, Axios, React Hook Form, Recharts, lucide-react, Socket.IO client |
| Server | Node.js, Express 4, Mongoose 8, Zod validation, JWT + bcryptjs, Helmet, CORS, rate limiting, HPP, Socket.IO |
| Data | MongoDB (local or Atlas) with mongoose models for listings, leases, payments, purchases and payouts |
| Integrations | Cloudinary, Razorpay, Nodemailer/SMTP, Google Gemini (with OpenAI-compatible failover), Google Maps / Places, pluggable live PG provider |
| Documents | PDFKit (agreements, receipts, reports), qrcode |

---

## Demo accounts

Password for every account below: **`PropertyHub@123`**

There are exactly five roles: **superadmin, owner, agent, customer, staff**. There is no Tenant role; customers named on a lease are the renters. Internal `tenant` fields on rentals, agreements, maintenance requests and payments simply mean the renter/customer.

| Role | Email | What to try |
| --- | --- | --- |
| Super Admin | `admin@propertyhub.dev` | Approve accounts/listings, manage users, reports, audit logs, settings |
| Property Owner | `owner@propertyhub.dev` | Publish a listing, review applications, sign an agreement, receive rent |
| Real Estate Agent | `agent@propertyhub.dev` | Add a listing for an owner, manage leads and visits, track separately agreed brokerage |
| Customer (renter) | `customer3@propertyhub.dev` | Pay rent, raise maintenance, e-sign agreement, view lease schedule |
| Customer / Buyer | `customer@propertyhub.dev` | Search, favourite, compare, enquire, book a visit, apply for a rental |
| Maintenance Staff | `staff@propertyhub.dev` | Update assigned work orders and upload completion photos |

Additional seeded accounts: `priya@` (owner), `riya@` (agent), `customer4@` (renter), `customer2@` (buyer), `staff2@` — all at `@propertyhub.dev` with the same password. Owner/agent accounts are pre-approved so you can use them immediately; create a fresh owner/agent from the registration page to see the admin approval queue.

---

## Configuration & fallbacks

Copy the examples before changing anything:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Every optional integration degrades gracefully:

| Feature | Configured | Without keys |
| --- | --- | --- |
| Email | SMTP sends verification/reset mail | Link is logged in the API console **and returned in dev JSON**; open it from the API log or UI toast |
| Images | Cloudinary upload + public IDs | Files saved to `server/uploads` and served statically |
| Payments | Real Razorpay test mode: orders, hosted checkout, signature-verified settlement, refunds and payouts | **No fallback and no sandbox simulator.** Config reports `mode: 'unavailable'`, `enabled: false`; order creation returns HTTP `503` with a setup message |
| AI search / chat / tips | Google Gemini (fast default, key-rotating) with optional OpenAI-compatible failover | Deterministic local parser, rent estimator and recommender |
| Maps | Interactive Google Maps embed | OpenStreetMap iframe centred on the listing/city |
| PG search data | Google Places (`PG_LIVE_PROVIDER=google`) or partner API (`PG_LIVE_PROVIDER=http`) | Clearly labelled demo catalog in MongoDB covering all Indian states/UTs; Gemini still interprets and explains queries |
| Google property importer | Super-admin **Google import** page searches Google Places and saves real places with photos and map links | Page shows a setup notice; no key means no import, never fabricated listings |
| Storage of documents | Cloudinary | Local disk under `server/uploads/documents` |
| Global site details | Super Admin publishes name, tagline, description, contact details and footer text from **Dashboard → Settings** | Sensible built-in defaults, then the last saved values |

`/api/auth/integrations` reports which integrations are live so the UI can show accurate labels. Production mode never returns dev email links.

### Payments and Razorpay

Payments are **real Razorpay only**. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to **test keys** in `server/.env`, and set `RAZORPAY_WEBHOOK_SECRET` so webhook events can be signature-verified. Live keys are ignored unless `ALLOW_LIVE_RAZORPAY=true` is deliberately set. Never commit keys or webhook secrets, and never place them in client code or docs; the public config exposes only the (masked in admin views) key id.

```env
RAZORPAY_KEY_ID=your-test-key-id
RAZORPAY_KEY_SECRET=your-test-key-secret
RAZORPAY_WEBHOOK_SECRET=your-webhook-signing-secret
RAZORPAY_CURRENCY=INR
# ALLOW_LIVE_RAZORPAY=true   # only for an intentional live deployment
```

There is no sandbox mode, no `sandbox_ok` signature, and no simulated success. When keys are missing or live keys are blocked, `GET /api/payments/config` reports `mode: 'unavailable'` with `enabled: false`, and `POST /api/payments/order` returns HTTP `503` with a clear "Razorpay is not configured"/"test keys" message. Offline payments recorded by owners use `gateway: 'manual'` with methods `cash`, `bank_transfer`, `upi` or `cheque`.

PropertyHub charges **no platform fee, subscription, listing fee, commission or deduction**. `platformFee` is always `0`; receipts and invoices say so. Purchase deals support a booking payment plus installments, and brokerage is a separately agreed agent payout tracked via `/api/payments/payouts` — never a platform commission. Relevant endpoints: `/api/payments/config`, `/api/payments/order`, `/api/payments/verify`, `/api/payments/webhook`, `/api/payments/:id/receipt`, `/api/payments/:id/invoice`, `/api/payments/:id/dispute`, `/api/payments/purchases`, `/api/payments/payouts` and `/api/admin/payment-settings`.

### AI configuration

Add a [Google Gemini API key](https://aistudio.google.com/app/apikey) to `server/.env` to enable live AI responses:

```env
GEMINI_API_KEY=your-primary-key
GEMINI_API_KEYS=optional-second-key,optional-third-key
GEMINI_MODEL=gemini-3.6-flash
AI_PROVIDER=auto
AI_TIMEOUT_MS=12000
```

`GEMINI_API_KEYS` adds comma-separated backup keys that are tried in order when a key hits its quota. If the configured model is busy or unavailable, `gemini-3.6-flash` and `gemini-3.5-flash-lite` are tried automatically. `AI_PROVIDER=auto` prefers Gemini and falls back to an OpenAI-compatible endpoint (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`) if Gemini is unavailable. No key required — the assistant, search parser and rent estimator run on a deterministic local engine otherwise.

### PG / co-living search

The public **PG** page (`/pg`) searches listings in every Indian state and union territory. Filter by state, city, room sharing, occupancy, food, furnishing, budget and audience (students, working professionals or employees), or enter a sentence such as _“girls PG for students in Kochi under ₹10k with food”_. Gemini extracts those filters and writes a short explanation of the matches; the local parser takes over if no key is configured.

Gemini does not fetch live inventory by itself. Three data modes are supported:

```env
PG_LIVE_PROVIDER=local   # default: labelled demo catalog seeded into MongoDB
# PG_LIVE_PROVIDER=google # Google Places (New), requires GOOGLE_MAPS_API_KEY
# PG_LIVE_PROVIDER=http   # partner listing API
# PG_PROVIDER_URL=https://provider.example.com/pg/search
# PG_PROVIDER_KEY=optional-bearer-token
# PG_DEFAULT_RADIUS_KM=15
```

Live results are merged ahead of catalog results and always show their source. Demo listings are explicitly labelled so they are never presented as verified live inventory. See [`docs/API.md`](docs/API.md) for the provider contract and response fields.

### Global ProHub Bot assistant

A floating robot button labelled **ProHub Bot** is pinned to the bottom-right corner of every page — home, search, PG, auth, property details and all five role dashboards. A green WhatsApp symbol sits directly beside it and opens a prefilled chat with the phone number configured by the Super Admin under **Site details → Contact phone** (`https://wa.me/<number>`, with `91` added to 10-digit Indian numbers). It opens a compact chat panel backed by `/api/ai/chat`, shows matching listing links, and clearly reports whether Gemini or the local fallback answered. For property questions the server first queries approved listings in MongoDB (including PG rooms) and passes them to the model, so replies name real titles, cities, configurations and prices from the catalogue — the assistant never says it lacks access to live inventory. If nothing matches it says so and suggests widening the search. It never claims to confirm real-time availability. The full assistant workspace remains at `/dashboard/assistant`; both use the same AI configuration and rate limits described above.

### Messaging across all roles

The Messages dashboard now supports a member directory. A Super Admin can message **every active member of every role** through `GET /api/users/directory/all`; other members can find any active member by **mobile number** through `GET /api/users/directory/search?phone=9876543210` (accepts separators/`+91`, minimum four digits). The found contact is selected by name in the composer and its name, role and phone remain attached to the saved conversation and chat header. Existing role-specific contact lists and property-based Message buttons still work.

### Reviews and star ratings

Signed-in users can rate any listing from one to five stars on the property detail page and submit a title plus comment. Verified renters' reviews publish immediately; visitor reviews go to super-admin moderation. Average ratings and review counts appear on property cards and detail pages, and a fresh seed includes reviews across Gujarat and other regions.

### Site details and timed maintenance

**Dashboard → Settings** is restricted to Super Admin. The **Site details shown everywhere** card changes the brand name, tagline, description, copyright, support email, phone, address and hours. These values flow through a public settings context into public pages, auth screens, dashboards, the footer, the contact page, the browser title and the meta description. Publishing dispatches a refresh event and a cross-tab storage notification, so open tabs update without a reload.

The **Scheduled site maintenance** card is also Super Admin-only:

1. Switch maintenance On, choose an IST date, start time, end time and visitor message.
2. During the window, everyone except Super Admin sees a maintenance screen with the reason and a live countdown — no property pages, buttons or ProHub Bot widget. Direct API calls from non-superadmins are also blocked with HTTP `503`; only sign-in, password recovery, public site settings and the Razorpay webhook stay reachable. A logged-out Super Admin can still reach **Super Admin sign in**, then gets a banner with a **Manage** link and can turn maintenance off from **Dashboard → Settings**.
3. At the end time the server automatically switches maintenance Off, writes an audit entry and closes every browser's maintenance screen. No manual action is required.

The end time must be later than the start and in the future when enabling. Auto-off runs on boot, on every settings read, and from a one-minute cron job, so it works even if nobody visits the site. Other roles get HTTP `403` from the settings API and do not see these controls. See [`docs/API.md`](docs/API.md) for the exact response shape and keys.

### Nationwide catalog

A fresh seed creates **324 approved listings** across all **36 Indian states/UTs**, with Gujarat heavily represented (**118 listings**) across Ahmedabad, Surat, Vadodara, Rajkot, Gandhinagar and Jamnagar. Coverage includes **rent, buy/sale, PG/co-living, apartment, house, villa, bungalow, plot, office and commercial** inventory. Every generated listing carries demo provenance (`source.provider: 'seed'`, `sourceLabel: 'Demo catalog listing'`, `verified: false`) so it is never presented as verified live stock.

A dedicated **girls-only PG** catalog adds **120 women-only co-living listings**: **72 in Gujarat** (12 in each of Ahmedabad, Surat, Vadodara, Rajkot, Gandhinagar and Jamnagar) and at least one in every other Indian state/UT. Each has `pgDetails.genderPolicy: 'girls'`, single/double/triple/dormitory room options, women wardens, CCTV, security and transparent demo pricing. Filter them with `GET /api/pg?genderPolicy=girls` or the **For → Girls** selector on the PG page, or ask ProHub Bot for "girls PG in Ahmedabad". To add them to an existing seeded database without wiping other demo data, run `npm run seed:girls-pg` (idempotent).

### Importing real Google places

Super admins can open **Dashboard → Google import** (or call `GET /api/properties/google/status` then `POST /api/properties/google/import`) to search Google Places and save real properties with their name, address, coordinates, photos and Google Maps link. Imports are deduplicated by Google place ID and are published immediately by default. The page includes a persistent **On / Off** switch (`PATCH /api/properties/google/toggle`): **On** uncomments `GOOGLE_MAPS_API_KEY` in `server/.env` and allows imports; **Off** comments it out and blocks all import requests. The browser reads the active key from `GET /api/config/maps` at runtime, so toggling never edits `client/.env` or reloads the page. The switch state is restored on every API restart.

Google does not supply rent, bedrooms or confirmed availability, so imported listings are marked `Google place`, `Price on request` and `source.verified: false`. They are real place records, not fabricated rental listings. `GOOGLE_MAPS_API_KEY` must have Places API (New) enabled; without it, the page and API clearly report that the importer is unavailable.

---

## Role capabilities

| Module | Super Admin | Owner | Agent | Customer | Staff |
| --- | :---: | :---: | :---: | :---: | :---: |
| Marketplace browsing | ✓ | ✓ | ✓ | ✓ | ✓ |
| Listing CRUD | ✓ | ✓ | ✓ (for an owner) | — | — |
| Listing approval | ✓ | — | — | — | — |
| Applications | view | review/approve | view assigned | apply/track | — |
| Agreements & e-sign | view | ✓ | ✓ | ✓ (after applying) | — |
| Leases & rent schedules | view all | portfolio | assigned | own lease (renter) | — |
| Rent payments & receipts | view all | collect | view assigned portfolio | pay/download | — |
| Purchase payments & installments | view all | manage own deals | view assigned deals | pay booking/installments | — |
| Payouts & brokerage | approve | request/view own | request/view own brokerage | — | request/view own |
| Maintenance | overview | assign/approve | — | raise/track (renter) | work/update |
| Leads & visits | all | own listings | assigned | own | — |
| Reports | all | portfolio | assigned portfolio | — | — |
| Site details & timed maintenance | ✓ | — | — | — | — |
| Chat & notifications | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## End-to-end workflows

### Listing → approval → marketplace

1. Owner/agent creates a listing at **Dashboard → Add property** with photos, price and address.
2. New listings enter `pending`; drafts stay private until submitted.
3. Super Admin reviews it in **Approvals** and approves or rejects with a reason.
4. Approved listings appear in the public marketplace with QR code, map, filters and compare.

### Application → agreement → active lease

1. A customer (renter) submits an application from the property detail page.
2. Owner approves it in **Applications**, which generates a rental agreement.
3. Both owner and customer e-sign the agreement in **Agreements**.
4. The second signature activates the rental: a rent schedule is generated, the property becomes occupied and notifications are sent. No platform fee or commission is created.

### Rent payment → receipt

1. The customer (renter) opens **Payments** and pays the due rent item.
2. With Razorpay test keys: real hosted checkout + signature verification. Without keys: HTTP `503` with a clear setup message — there is no sandbox fallback.
3. Settlement marks the schedule item paid and creates a zero-fee receipt; **Download receipt** and **Invoice** return PDFs that state no fee was deducted.

### Purchase → booking → installments

1. Owner/agent creates a purchase plan with a booking amount and separately agreed brokerage rate.
2. The buyer pays the booking and later installments through real Razorpay checkout (or records offline payments with `gateway: 'manual'`).
3. Every payment has `platformFee: 0`; brokerage is paid to the agent as a separate payout, never deducted from the buyer.

### Maintenance

1. The customer (renter) raises a request with category, priority and photos.
2. Owner assigns a staff member; staff moves it to in-progress and attaches proof.
3. Owner approves or rejects the work with a note. Every transition notifies the parties and writes an audit entry.

---

## Project structure

```text
propertyhub/
├── package.json              # root scripts (concurrently, seed, build)
├── server/
│   ├── src/
│   │   ├── config/           # env, db, constants
│   │   ├── controllers/      # 19 resource controllers
│   │   ├── middleware/       # auth, RBAC, validation, errors, upload
│   │   ├── models/           # mongoose schemas
│   │   ├── routes/           # /api/* route modules
│   │   ├── services/         # ai, chat, lease, payment, pdf, qr, razorpay, socket, storage, jobs
│   │   ├── utils/            # tokens, mailer, notify, audit, rent, helpers
│   │   ├── seed/             # idempotent demo data seeder
│   │   ├── app.js
│   │   └── index.js
│   ├── scripts/smoke.js      # API regression checks
│   └── uploads/              # local fallback storage
└── client/
    └── src/
        ├── components/       # layout, property, ui primitives, brand
        ├── context/          # auth, toast, notifications, compare
        ├── lib/              # axios client, utils, constants, socket, payment
        └── pages/            # auth, public, dashboard
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run install:all` | Install root, server and client dependencies |
| `npm run dev` | Run API + Vite together with coloured logs |
| `npm run seed` | Recreate demo data (`--fresh`), including the girls-only PG catalog |
| `npm run seed:girls-pg` | Add girls-only PG listings to an existing database without wiping it |
| `npm run build` | Production build of the React client |
| `npm start` | Start the Express server (serves `client/dist`) |
| `npm --prefix server run smoke` | Run the API smoke suite against a running server |

---

## Testing

`server/scripts/smoke.js` exercises registration/login for all five roles, RBAC, listing filters, nationwide PG filters/search and AI interpretation, favourites, applications, agreements, payments, maintenance, chat, reports and settings. It also checks that `/api/payments/config` reports `mode: 'unavailable'` with simulated success disabled when no keys are configured (or a real `razorpay` mode when test keys are present), that order creation returns `503` when unconfigured, that seeded payments have `platformFee: 0`, that the income report shows `fees: 0`, and that purchases/payouts are role-scoped. No fake Razorpay signatures are submitted. Run the API first, then:

```bash
npm --prefix server run smoke
```

The suite creates its own records where needed, so run it against a seeded development database. It reports each check as PASS/FAIL and exits non-zero on failure.

---

## Deployment

For the full Render + MongoDB Atlas walkthrough, including seeding data before deployment, see [`docs/RENDER.md`](docs/RENDER.md).

### Single Node host (simplest)

1. Set `NODE_ENV=production`, strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, your `MONGODB_URI`, `CLIENT_URL` and `SERVER_URL`. The server refuses to start in production without the JWT secrets and MongoDB URI.
2. Configure real SMTP, Cloudinary and Razorpay credentials. Payments require `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`; use test keys unless `ALLOW_LIVE_RAZORPAY=true` is an intentional choice. There is no sandbox fallback. For AI features (ProHub Bot, natural-language search and PG interpretation), set `GEMINI_API_KEY` and optional `GEMINI_API_KEYS` / `GEMINI_MODEL`; the local fallback works without them. For Google import or live PG places, set a server-side `GOOGLE_MAPS_API_KEY` with Places API (New) enabled.
3. When the importer switch is On, the browser gets the Maps key from `GET /api/config/maps` at runtime. `VITE_GOOGLE_MAPS_API_KEY` in `client/.env` is only a static fallback for builds without the API; leave it blank to rely on the runtime key/OpenStreetMap fallback. Restrict the browser key by HTTP referrer in Google Cloud.
4. `npm run install:all && npm run build`
5. `npm start` — Express serves the SPA and API on `PORT`.
6. Put a reverse proxy (Nginx/Caddy) in front, terminate TLS, and allow the refresh cookie through.

### Split hosting

- **API:** deploy `server/` to Render/Railway/Fly/Azure App Service. Set all server env vars and persist `server/uploads` if you rely on local storage (or configure Cloudinary).
- **Web:** deploy `client/` to Netlify/Vercel/Cloudflare Pages. Set `VITE_API_URL` to the public API URL (e.g. `https://api.example.com/api`), `VITE_SOCKET_URL` to the API origin, and optionally `VITE_GOOGLE_MAPS_API_KEY` to a browser-restricted Maps key. All `VITE_*` values are embedded in the client bundle; never put server secrets there.
- Enable CORS for your web origin via `CLIENT_URL`; use HTTPS in production so the httpOnly refresh cookie is sent with `SameSite=None; Secure` (handled by the auth middleware when `NODE_ENV=production`).
- Run `npm run seed` **only in development**. In production, create the first super admin through your own secure process.

### MongoDB Atlas

Set `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/propertyhub?retryWrites=true&w=majority`, allow your server IP in Atlas Network Access, and keep credentials only in the hosting provider's secret store.

---

## API documentation

See [`docs/API.md`](docs/API.md) for the full endpoint reference, request bodies, response shapes and role guards. All endpoints are prefixed with `/api`. Authenticated requests send `Authorization: Bearer <accessToken>`; the refresh token is an httpOnly cookie.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot reach the server` in the UI | Start the API (`npm --prefix server run dev`) or check `VITE_API_URL`. |
| Login works but reload logs out | Confirm cookies are enabled and `CLIENT_URL` matches the browser origin exactly. |
| Images 404 after upload | You are using the local storage fallback; ensure `server/uploads` exists and Express is serving it, or configure Cloudinary. |
| Payments report `mode: 'unavailable'` or order creation returns `503` | Razorpay is not configured (or a live key is blocked). Add **test** `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` to `server/.env`, set `RAZORPAY_WEBHOOK_SECRET`, then restart the API. There is no sandbox simulator. |
| Verification link appears in API logs | SMTP is not configured; this is the documented dev fallback. |
| ProHub Bot says it is using the local engine | No Gemini/OpenAI key is configured, or the provider hit a quota/timeout. Add keys in `server/.env`; the fallback is intentional. |
| Google import says "unavailable" | Add a server-side `GOOGLE_MAPS_API_KEY` with Places API (New) enabled, then restart the API. The browser key in `client/.env` is not used for imports. |
| A review is not visible on a listing | Reviews from visitors without a verified lease are pending super-admin moderation; approve it in the admin reviews queue. |
| `npm run build` fails with esbuild | Run `npm rebuild esbuild` inside `client/`, then rebuild. |
| Empty dashboards after seeding | Re-run `npm run seed` and confirm `MONGODB_URI` points to the same database the API uses. |
