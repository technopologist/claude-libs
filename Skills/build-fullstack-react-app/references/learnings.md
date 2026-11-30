# Learnings from ShopEase (the blueprint)

Each item records what happened on the eCommerce build (`C:\Claude\Projects\eCommerce`, live at https://shopease-a098.onrender.com) and what the template now does about it.

## Architecture

- **One process, one port.** Express mounts `/api`, then Vite middleware (dev) or `dist/` (prod). It deploys as one artifact, and there's no CORS and no second service to keep in sync. Running `vite` directly gives a frontend with no API, so the docs say "don't run vite".
- **The mock layer's shape survived the real API.** ShopEase started with a mock `services/api.js`. The real client kept the same function names and return shapes, so no page changed. Keep pages talking only to `services/api.js`.
- **Shared pricing module.** `src/utils/pricing.js` runs in the browser (preview) and on the server (truth). This only works while it uses no browser-only APIs. The template also shares `domain.js` and `time.js` the same way.

## Data and correctness

- **Never trust client money.** The original order payload carried prices and totals from the cart. The server now accepts only `{id, qty}`, re-reads prices, and computes totals with `calcTotals`. The smoke test sends a fake `price: 0.01` to prove it's ignored.
- **Row locks prevent overselling.** `SELECT … FOR UPDATE` on the product rows, then the stock check, decrement and insert happen in one transaction. That needs the Neon `Pool` (WebSocket), not the HTTP `neon()` query function, which can't do interactive transactions. Bookings use the same pattern on the resource row.
- **Line items in a table, not jsonb.** Orders first stored `items` as a jsonb column. That was migrated to `order_items` (FKs, `line_no`, UNIQUE per product), with a guarded one-off migration in `migrate()` that checks `information_schema`, moves the data in a transaction and drops the column. Keep relational data relational and use jsonb for opaque blobs (contact, totals).
- **Snapshots.** `name` and `unit_price` are copied at purchase time, so catalog edits don't rewrite history. Display-only fields (emoji, color) are joined live.
- **numeric comes back as strings** from node-postgres. Cast to `float8` in a shared column list.
- **jsonb reorders keys.** Compare jsonb objects key by key, not by `JSON.stringify`. The first smoke run of this template failed on exactly that.
- **Search hygiene.** Use a whitelisted sort map (never interpolate `sort`), escape `\ % _` for ILIKE, and parameterize everything.

## Production hardening

- **trust proxy = 3 on Render.** The path is client → Cloudflare → Render LB. With `trust proxy 1`, `req.ip` was a shared internal LB address, so the per-IP rate limit was effectively global, and one busy user could lock everyone out. It was measured with a temporary `/api/debug/ip` endpoint, which was committed and then removed in a follow-up commit. The template ships that endpoint behind `EXPOSE_IP_DEBUG=1` instead, so no code churn is needed.
- **helmet only in prod.** Its strict CSP breaks Vite's inline HMR scripts in dev.
- **Assets.** Hashed `/assets` get `immutable, max-age=1y`. `index.html` is not cached that way.
- **Express 5 wildcard.** The SPA fallback is `app.get('/{*path}')`. `'*'` throws in Express 5's path-to-regexp.
- **Unknown `/api/*` returns JSON 404** from the API router's own catch-all, before the SPA fallback, so API typos don't return HTML.
- **Graceful shutdown.** Render sends SIGTERM on deploy: close the server, `pool.end()`, and force-exit after 10 s.
- **Health check pings the DB**, so Render won't route traffic to an instance that can't reach Neon.
- **Neon idle disconnects.** Template addition: `pool.on('error', …)` so an idle client dropped by compute auto-suspend doesn't crash the process.

## Deployment

- **`NODE_ENV=production` on Render breaks the build.** `npm ci` skips devDependencies (vite, plugin-react). Prod mode comes from `npm start` → `--prod` instead.
- **API-created services don't build on push.** The service was created via the Render API from the public repo URL, and pushes didn't trigger deploys until GitHub was connected. Trigger with `POST /v1/services/<id>/deploys` (`scripts/render.mjs deploy`).
- **Region pairing.** Render Ohio ↔ Neon aws-us-east-2. Every query crosses that link, so keep them together.
- **Pooled connection string** (`-pooler` host) for the app.
- **Node ≥ 22** for `--env-file-if-exists` and the global `WebSocket` the Neon driver uses. `render.yaml` pins `NODE_VERSION=24`.

## Local development

- **Local `.env` pointed at the production DB.** Test orders were real rows that drained live stock and had to be deleted and restocked by hand. The template defaults to a `_dev` database, smoke-test rows use a `smoke-` customer prefix, and the smoke test deletes its own rows.
- **Stale node on Windows.** Stopping `npm run dev` can leave the child `node` listening on 5173, so the next run silently hits old code. Check `Get-NetTCPConnection -LocalPort 5173 -State Listen`.
- **Namespaced localStorage keys** (`<slug>:`), so several apps on `localhost:5173` don't share carts or customer ids.
- **No test suite.** Verification is `npm run build` + `curl`/smoke + a browser pass. The smoke script makes this repeatable, so extend it with every rule change.
- **Windows embedded Postgres defaults to WIN1252.** If you test against a local Postgres, initialise it with `--encoding=UTF8` (Neon is always UTF-8, and seed emoji fail otherwise).

## Safety rails that apply to every build

- Demo payment only (last4). Real money goes through a hosted provider.
- Confirm before outward actions: creating databases in a project that serves a live app, creating Render services, making a repo public, pushing.
- Never echo connection strings or API keys into chat, commits or URLs.
