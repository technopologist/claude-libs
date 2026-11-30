# {{APP_NAME}}

Online booking: **React + Vite** front end and a **Node.js + Express** API backed by **Neon serverless Postgres**, served from one Node process.

## Run it

1. Create a Neon database and copy its **pooled** connection string (host contains `-pooler`). Use a separate dev database or branch for local work.
2. `cp .env.example .env` and paste it into `DATABASE_URL`.
3. Then:

```bash
npm install
npm run dev      # http://localhost:5173 (API + app, hot reload)
npm run smoke    # end-to-end API check against the running dev server
```

Tables are created and seed data is loaded automatically on first start. Requires Node 22+.

## Deploy (Render)

`render.yaml` describes one Node web service in the Ohio region, next to a Neon database in AWS us-east-2.

1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, select the repo, and enter `DATABASE_URL` when prompted.
3. Render runs `npm ci && npm run build`, then `npm start`, and checks `/api/health`.
4. `npm run smoke -- https://<your-service>.onrender.com`

To run production mode locally: `npm run build && npm start`.

## What you can test

- **Browse** {{RESOURCE_PLURAL}}, filter by category, search (filters live in the URL).
- **Pick a time**: choose a date up to the booking horizon, a duration and a free start time. Full and past slots are disabled.
- **Book**: contact details and a demo card form (only the last four digits reach the server; use 4242 4242 4242 4242). Promo codes `WELCOME10` and `NOFEE`.
- **My bookings**: upcoming and past bookings for this browser; cancel up to the cutoff before the start.

## Structure

```
server/
  index.js            Express entry: /api + the app (Vite middleware in dev, dist/ in prod)
  api.js              REST routes; availability and booking rules
  db.js               Neon pool, schema migration, seeding
  seed-resources.js   initial resources
scripts/smoke.mjs     end-to-end API check (local or deployed)
src/
  config/domain.js    names, time zone, hours, slot rules (shared with the server)
  utils/pricing.js    totals, fees, tax, promo codes (shared with the server)
  utils/time.js       date helpers and formatting in the venue time zone (shared)
  services/api.js     the only fetch client for /api
  services/storage.js namespaced localStorage helpers
  components/ pages/  UI
```

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/categories` | |
| GET | `/api/resources` | `search`, `category` |
| GET | `/api/resources/:id` | |
| GET | `/api/resources/:id/availability?date=YYYY-MM-DD` | slots with `remaining` capacity |
| GET | `/api/bookings` | bookings for the calling browser (`X-Customer-Id`) |
| GET | `/api/bookings/:id` | |
| POST | `/api/bookings` | `{ resourceId, start, slots, contact, payment:{last4}, promoCode, notes }` |
| POST | `/api/bookings/:id/cancel` | until `cancelCutoffHours` before the start |
| GET | `/api/health` | health check (pings the database) |

The server derives slots from the configured hours, prices bookings from the database, and checks availability while holding a row lock on the resource, so two people can't book the same slot and client-side prices aren't trusted. Production mode adds helmet security headers and per-IP rate limits (20 bookings / 15 min, 300 requests / min).
