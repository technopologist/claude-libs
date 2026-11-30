# Deploying to Render (+ Neon)

## Prerequisites

- `RENDER_API_KEY` in the app's `.env` (Render dashboard → Account settings → API keys). Never commit it.
- A **prod** database URL (pooled) kept out of the repo. Pass it as `--database-url` or `$PROD_DATABASE_URL`.
- A GitHub repo. If the Render GitHub app isn't connected, it must be **public**, and pushes won't auto-deploy.

## Option A: API (what ShopEase used)

```bash
# who am I deploying as (first owner is used by default; pass --owner to choose)
node --env-file-if-exists=.env SKILL_DIR/scripts/render.mjs owners

node --env-file-if-exists=.env SKILL_DIR/scripts/render.mjs create \
  --name <slug> --repo https://github.com/<owner>/<repo> \
  --database-url "<prod pooled url>" [--region ohio] [--plan free] --wait

# after each later push (until GitHub is connected in the dashboard)
node --env-file-if-exists=.env SKILL_DIR/scripts/render.mjs deploy <srv-id> --wait
node --env-file-if-exists=.env SKILL_DIR/scripts/render.mjs status <srv-id>
```

`create` sends: `type: web_service`, `runtime: node`, `buildCommand: npm ci && npm run build`, `startCommand: npm start`, `healthCheckPath: /api/health`, env `DATABASE_URL` and `NODE_VERSION=24`. That matches the live ShopEase service (`srv-dc2t35avcj2c73auti00`), read back through the API on 2026-11-30. The `create` call itself hasn't been re-run since then. If the API rejects the body, read the error and use Option B.

The service URL is `https://<slug>-<suffix>.onrender.com`; `create` prints it.

## Option B: Blueprint (dashboard)

Render → **New → Blueprint** → choose the repo. `render.yaml` is already in the template. Enter `DATABASE_URL` when prompted. Connecting GitHub this way also enables auto-deploy on push.

## After the first deploy

1. `npm run smoke -- https://<url>`: all checks must pass, including SPA fallback, CSP and immutable assets.
2. **Measure proxy hops.** `render.mjs env <srv-id> EXPOSE_IP_DEBUG=1`, `render.mjs deploy <srv-id> --wait`, then `curl https://<url>/api/debug/ip` and compare `ip` with the user's public IP (`curl https://api.ipify.org`). If they differ, inspect `ips` and `xff`, set `TRUST_PROXY_HOPS` to the right count, and redeploy. Then remove `EXPOSE_IP_DEBUG` (set it to `0`) and redeploy. On Render behind Cloudflare it has been 3.
3. Fill `{{LIVE_URL}}`, `{{RENDER_SERVICE_ID}}`, `{{GITHUB_REPO}}` in the project `CLAUDE.md`.

## Gotchas

- Don't set `NODE_ENV=production` on the service: the build loses devDependencies (vite).
- Free plan instances sleep after idle time. The first request then takes ~30–60 s, and the health check covers the DB too. Recommend `starter` before real users.
- Env var changes apply only on the next deploy.
- The smoke test uses ~5 of the 20 bookings per 15 min the rate limit allows per IP. Don't loop it against prod.
- Smoke rows on prod are cancelled but stay unless the smoke run's `DATABASE_URL` is the prod one. They're harmless, and you can delete them with `DELETE FROM bookings WHERE customer_id LIKE 'smoke-%'`.
