# Deploy PropertyHub to Render with MongoDB Atlas

This deploys the whole app as **one Render Web Service**: Express serves the API and the built React app from `client/dist`.

No UI, role, payment, PG or dashboard logic changes are required.

---

## 1. Create the database

1. Create a **MongoDB Atlas** cluster.
2. Create a database user and save its password.
3. In **Network Access**, allow access from anywhere (`0.0.0.0/0`). Render does not have a fixed IP on the free plan.
4. Copy the connection string:

```text
mongodb+srv://USER:PASSWORD@cluster.mongodb.net/propertyhub?retryWrites=true&w=majority
```

Keep this string only in Render environment variables. Never commit it.

---

## 2. Put properties in the database

Public visitors only see **approved** properties. The seed data contains approved listings, so pick one of these options.

### Option A — seed a fresh Atlas database from your computer

Use a separate database name, for example `propertyhub-demo`. This command **wipes that database** and fills it with the full demo catalog.

From `C:\projmern` in PowerShell:

```powershell
$env:NODE_ENV='development'
$env:MONGODB_URI='mongodb+srv://USER:PASSWORD@cluster.mongodb.net/propertyhub-demo?retryWrites=true&w=majority'
npm --prefix server run seed:fresh
```

The seeder refuses to run when `NODE_ENV=production`, so it cannot accidentally wipe a Render production database.

### Option B — move your existing local MongoDB data

If your local database already has the properties you want:

```powershell
mongodump --uri="mongodb://127.0.0.1:27017/propertyhub" --out=propertyhub-backup
mongorestore --uri="mongodb+srv://USER:PASSWORD@cluster.mongodb.net/propertyhub?retryWrites=true&w=majority" propertyhub-backup/propertyhub
```

Only restored listings with `status: 'approved'` are visible publicly.

---

## 3. Push the repository to GitHub

The Git repository must be created in the project root:

```text
C:\projmern
```

Do **not** use `C:\projmern\PropertyHub`; that folder is not the app root.

The root `.gitignore` already excludes:

- `.env`
- `node_modules`
- `client/dist`
- `server/uploads`
- the stray `PropertyHub/` folder

---

## 4. Create the Render service

In Render:

1. Click **New +** → **Web Service**.
2. Connect your GitHub repository.
3. Render should detect `render.yaml`.
4. Use these settings if you configure it manually:

| Setting | Value |
| --- | --- |
| Root Directory | `.` |
| Runtime | Node |
| Build Command | `npm run install:all && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Plan | Free or paid |

---

## 5. Set environment variables in Render

Required:

```env
NODE_ENV=production
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.mongodb.net/propertyhub?retryWrites=true&w=majority
JWT_ACCESS_SECRET=long-random-secret
JWT_REFRESH_SECRET=another-long-random-secret
CLIENT_URL=https://YOUR-SERVICE.onrender.com
SERVER_URL=https://YOUR-SERVICE.onrender.com
```

`CLIENT_URL` and `SERVER_URL` must match the public Render URL exactly. If you add a custom domain, change both to the custom domain.

The blueprint in `render.yaml` already generates the JWT secrets and marks secret values for manual entry.

### Optional integrations

Only add these if you want them live:

```env
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=PropertyHub <no-reply@your-domain.com>

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
RAZORPAY_CURRENCY=INR
ALLOW_LIVE_RAZORPAY=false

GEMINI_API_KEY=
GOOGLE_MAPS_API_KEY=
PG_LIVE_PROVIDER=local
```

Do not set `ALLOW_LIVE_RAZORPAY=true` unless you are deliberately accepting live payments.

For Razorpay webhooks, point them to:

```text
https://YOUR-SERVICE.onrender.com/api/payments/webhook
```

---

## 6. Deploy and verify

After the first deploy, open:

```text
https://YOUR-SERVICE.onrender.com/api/health
```

Expected:

```json
{ "status": "healthy" }
```

Then check:

```text
https://YOUR-SERVICE.onrender.com/api/properties/highlights
https://YOUR-SERVICE.onrender.com/
```

If `highlights` returns properties and statistics, the database connection and built frontend are working.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Missing required production environment variables` | Set `MONGODB_URI`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in Render. |
| Health says `degraded` | Atlas Network Access or `MONGODB_URI` is wrong. |
| Homepage has no properties | The connected database has no `approved` properties. Seed or restore data into that exact database. |
| Login works but reload logs out | `CLIENT_URL` must exactly match the browser origin. |
| Payments show unavailable | Razorpay keys are not configured. There is no simulated success. |
| Gemini features use local fallback | `GEMINI_API_KEY` is missing in Render. The local key in `server/.env` is not uploaded. |

Do not run `npm run seed` on Render. Seeding is a development operation and wipes the target database.
