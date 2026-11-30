---
name: build-fullstack-react-app
description: Scaffold, verify and deploy a full-stack booking/reservation web app (React + Vite SPA, Express API, Neon Postgres, one Node process on Render) for any domain - tennis or pickleball courts, doctor or clinic appointments, salon or barber slots, equipment or kayak rentals, meeting rooms, studios, tutors, campsites. Use when the user asks to build, create, scaffold or deploy a booking, scheduling, reservation, appointment or rental app or website, or "an app like the eCommerce/ShopEase one" for a new domain. Also covers the catalog + cart + orders variant.
---

# Build a full-stack React app (booking blueprint)

This skill turns a domain description into a deployed app in about an hour. It is built from the ShopEase eCommerce store (`C:\Claude\Projects\eCommerce`), and every rule in it comes from something that went wrong or was corrected there. The stack is fixed. Don't re-litigate it unless the user asks:

- **One Node process** (Express 5) serves `/api` and the React SPA. Vite runs as middleware in dev, and `dist/` is served in prod. Never split it into separate frontend and backend services.
- **Neon serverless Postgres** through `@neondatabase/serverless` `Pool` (WebSocket transport, which gives interactive transactions). Schema lives in `server/db.js` `migrate()`, which is idempotent and runs on every boot.
- **Render** web service in **Ohio**, next to Neon **aws-us-east-2**.
- No accounts: an anonymous per-browser UUID goes in `X-Customer-Id`.

`SKILL_DIR` below means this skill's folder: `~/.claude/skills/build-fullstack-react-app`.

## Workflow

### 1. Domain brief (ask once, then default)

Fill this table from the user's request. For anything they didn't say, use a sensible default for the domain. Ask (one AskUserQuestion, at most 4 questions) only about things that change the data model: the **booking unit** (time slots vs whole days), whether a resource can take **several overlapping bookings** (capacity), and whether to **deploy now**. Read `references/domain-modeling.md` to map the domain.

| Field | Example (tennis) | Goes into |
|---|---|---|
| App name, emoji, slug | Court Club, 🎾, court-club | scaffold flags |
| Resource noun (singular/plural) | court/courts | `DOMAIN.resource` |
| Booking noun | booking / appointment / rental | `DOMAIN.booking` |
| Time zone (IANA) | America/New_York | `DOMAIN.timezone` |
| Slot length, min/max slots | 60 min, 1–3 | `DOMAIN.slotMinutes/minSlots/maxSlots` |
| Opening hours per weekday | 07:00–22:00 | `DOMAIN.hours` |
| Horizon, lead time, cancel cutoff | 14 d, 0 min, 24 h | `DOMAIN.*` |
| Capacity per resource | 1 (court), 4 (pickleball block) | seed `capacity` |
| Price model | per slot, + fee + tax, promos | `pricing.js`, seed `price_per_slot` |
| Payment | demo card (last4 only) or none | `DOMAIN.requirePayment` |
| Seed resources | 4–8 realistic ones with categories | `server/seed-resources.js` |

If the domain needs something the template lacks (per-service durations, staff choice, quantity rentals, a cart), read `references/variants.md` before coding.

### 2. Scaffold

```bash
node SKILL_DIR/scripts/scaffold.mjs <target-dir> --name "Court Club" --emoji "🎾" --resources courts
```

It copies `templates/`, fills `{{APP_NAME}}`, `{{APP_SLUG}}` and related tokens, and refuses a non-empty directory. `{{LIVE_URL}}`, `{{RENDER_SERVICE_ID}}` and `{{GITHUB_REPO}}` stay in `CLAUDE.md` until after the deploy. Then customize, touching only these files for a pure re-skin:

- `src/config/domain.js`: wording, time zone, hours, slot rules, limits.
- `src/utils/pricing.js`: currency, tax, fee, promo codes.
- `server/seed-resources.js`: real resources (ids are short stable strings, `price_per_slot` is a number, `features` is an array).
- `src/index.css` `:root` tokens: palette (`--primary*`, `--hero-from/to`).
- `README.md` "What you can test" section.

Seed edits apply only to an **empty** `resources` table. On a DB that's already seeded, add a guarded data migration in `migrate()` (or drop the dev DB).

### 3. Database

Use one Neon project for many apps, with one database per app per environment: `<slug_db>` for prod and `<slug_db>_dev` for local. The local `.env` must point at `_dev`. In ShopEase, local testing used the production DB, so test orders drained live stock.

- If the user has a Neon project: `NEON_ADMIN_URL=<any pooled URL to that project> node SKILL_DIR/scripts/neon-db.mjs create <slug_db> <slug_db>_dev` (run it inside the app after `npm install`). It prints both URLs. Creating a database in a project that serves a live app is an outward change: confirm it with the user first.
- Otherwise ask them to create a project in the Neon console (region **AWS us-east-2**) and paste the **pooled** connection string (host has `-pooler`).
- Never print or commit connection strings. `.gitignore` already ignores `.env*` except `.env.example`.

### 4. Verify locally (no test suite: this is the test)

```bash
npm install                # Node 22+ required (global WebSocket, --env-file-if-exists)
npm run build              # frontend compiles
npm run dev                # run in background; wait for "running at"
npm run smoke              # end-to-end API checks; must print "All checks passed"
```

`npm run smoke` covers health, JSON 404s, bad input, the horizon, misaligned starts, **N+2 parallel bookings for one slot where exactly `capacity` succeed**, server-side totals that ignore client prices, per-customer scoping, cancel and re-cancel, and freed slots. It deletes its own `smoke-%` rows through `DATABASE_URL`. Then check prod mode: `npm run build && PORT=5174 npm start`, then `npm run smoke -- http://localhost:5174 --prod`, which adds the SPA fallback, CSP header and immutable assets. If Claude in Chrome is connected, click through browse → pick slot → book → My bookings → cancel, and check the console for errors.

Windows: a stopped `npm run dev` can leave `node` listening on the port. Check with `Get-NetTCPConnection -LocalPort 5173 -State Listen` and stop that PID before restarting, or you'll test a stale server.

Whenever you change server rules, extend `scripts/smoke.mjs` in the same change.

### 5. GitHub

Commit and push only when the user asks; per session rules, ask before creating a public repo. `gh` may not be installed: check `gh --version`, and otherwise ask the user to create an empty repo and give its URL. Without the Render GitHub app the repo must be **public** for Render to pull it.

### 6. Deploy to Render

Read `references/deploy-render.md`. Short version:

```bash
node --env-file-if-exists=.env SKILL_DIR/scripts/render.mjs create --name <slug> --repo https://github.com/<owner>/<repo> --database-url "$PROD_DATABASE_URL" --wait
node --env-file-if-exists=.env SKILL_DIR/scripts/render.mjs deploy <srv-id> --wait   # after every push
npm run smoke -- https://<slug>.onrender.com
```

Creating a service and setting env vars are outward actions, so confirm first (and the free plan sleeps when idle). **Never set `NODE_ENV=production` on Render.** `npm ci` would then skip devDependencies and the Vite build fails. Prod mode comes from `npm start --prod`.

After the first deploy, verify the proxy hop count (rate limits key on `req.ip`): set `EXPOSE_IP_DEBUG=1`, redeploy, compare `/api/debug/ip` with the user's public IP, set `TRUST_PROXY_HOPS` if 3 is wrong, then remove the flag and redeploy.

### 7. Hand-off

- Fill the deploy placeholders in the project's `CLAUDE.md` (live URL, service id, repo) and adjust anything the domain changed.
- Save a project memory with the live URL, service id and the prod/dev database names.
- Tell the user what was verified (smoke output), what wasn't (for example a browser pass), the live URL, and the promo codes and demo card to try.

## Non-negotiable rules (why: `references/learnings.md`)

1. Server is authoritative for money and availability. Clients send ids, a start instant and a count, never prices or totals. Recompute with the shared `calcTotals`.
2. Booking creation locks the resource row (`SELECT … FOR UPDATE`) and re-derives slots with the **same** `daySlots()` the availability endpoint uses, all in one transaction.
3. Snapshot `name` and `unit_price` onto the booking or order row. Join emoji and color live.
4. Times: generate slots in SQL with `(date + time) AT TIME ZONE DOMAIN.timezone`, store `timestamptz`, and format in the venue zone on the client. Never use the browser's or server's zone.
5. Shared modules (`domain.js`, `pricing.js`, `time.js`) contain no browser-only APIs. They run in Node too.
6. `src/services/api.js` is the only `fetch` site. Errors carry `.status`, and a 404 becomes `null` where pages expect it.
7. Cast `numeric` to `float8` in SELECTs. Use a whitelist for sort columns. Escape `%`/`_` in ILIKE search. Parameterize everything.
8. Validate `X-Customer-Id` (`^[a-zA-Z0-9-]{8,64}$`) and scope every read and write by it.
9. Payment is demo-only: accept and store `last4`, nothing else. Real payment means a hosted provider (Stripe Checkout), never raw card numbers.
10. Prod: helmet, `trust proxy` 3 hops, rate limits (20 writes / 15 min, 300 req / min), `/assets` immutable 1y, SPA fallback `/{*path}` (Express 5 syntax), `/api` 404s as JSON before the fallback, `/api/health` pings the DB, graceful SIGTERM.
11. Schema changes go only in `migrate()`, written idempotently (`IF NOT EXISTS`, guarded data moves in a transaction).
12. Never open browser `alert`/`confirm` dialogs in the UI. Use the two-step button pattern (they also block browser automation).
