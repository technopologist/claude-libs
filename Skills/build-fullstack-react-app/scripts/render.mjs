#!/usr/bin/env node
// Render REST API helper. Needs RENDER_API_KEY (env or the cwd's .env when
// run with `node --env-file-if-exists=.env`).
//
//   node render.mjs owners
//   node render.mjs create --name court-club --repo https://github.com/me/court-club \
//                          [--region ohio] [--plan free] [--branch main]
//        (reads DATABASE_URL for the service from --database-url or $PROD_DATABASE_URL)
//   node render.mjs deploy <serviceId> [--wait]
//   node render.mjs status <serviceId>
//   node render.mjs env <serviceId> KEY=value [KEY=value ...]   # upserts, then redeploy to apply
//
// The repo must be public unless GitHub is connected to Render. Services
// created this way don't redeploy on push until GitHub is connected in the
// Render dashboard, so run `deploy` after each push.
const API = 'https://api.render.com/v1';
const key = process.env.RENDER_API_KEY;
if (!key) {
  console.error('RENDER_API_KEY is not set.');
  process.exit(1);
}

const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i > 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};

async function render(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAILED = new Set(['build_failed', 'update_failed', 'canceled', 'pre_deploy_failed', 'deactivated']);

async function waitForDeploy(serviceId, deployId) {
  for (let i = 0; i < 120; i++) {
    const d = await render(`/services/${serviceId}/deploys/${deployId}`);
    process.stdout.write(`\r  ${d.status.padEnd(24)}`);
    if (d.status === 'live') return console.log('\n  deploy is live');
    if (FAILED.has(d.status)) {
      console.log(`\n  deploy ended: ${d.status}. Check the logs in the Render dashboard.`);
      process.exit(1);
    }
    await sleep(10_000);
  }
  console.log('\n  still not live after 20 minutes; check the dashboard.');
  process.exit(1);
}

if (cmd === 'owners') {
  for (const { owner } of await render('/owners?limit=20')) console.log(owner.id, owner.type, owner.name);
} else if (cmd === 'create') {
  const name = flag('name');
  const repo = flag('repo');
  const dbUrl = flag('database-url', process.env.PROD_DATABASE_URL);
  if (!name || !repo || !dbUrl) {
    console.error('create needs --name, --repo and --database-url (or $PROD_DATABASE_URL).');
    process.exit(1);
  }
  const owners = await render('/owners?limit=20');
  const ownerId = flag('owner', owners[0]?.owner.id);
  const result = await render('/services', {
    method: 'POST',
    body: {
      type: 'web_service',
      name,
      ownerId,
      repo,
      branch: flag('branch', 'main'),
      autoDeploy: 'yes',
      envVars: [
        { key: 'DATABASE_URL', value: dbUrl },
        { key: 'NODE_VERSION', value: '24' },
      ],
      serviceDetails: {
        runtime: 'node',
        region: flag('region', 'ohio'),
        plan: flag('plan', 'free'),
        healthCheckPath: '/api/health',
        envSpecificDetails: { buildCommand: 'npm ci && npm run build', startCommand: 'npm start' },
      },
    },
  });
  const service = result.service ?? result;
  console.log(`created ${service.id}  ${service.serviceDetails?.url ?? ''}`);
  console.log(`dashboard ${service.dashboardUrl ?? ''}`);
  if (result.deployId) {
    console.log(`first deploy ${result.deployId}`);
    if (argv.includes('--wait')) await waitForDeploy(service.id, result.deployId);
  }
} else if (cmd === 'deploy') {
  const id = argv[1];
  const d = await render(`/services/${id}/deploys`, { method: 'POST', body: { clearCache: 'do_not_clear' } });
  console.log(`deploy ${d.id} ${d.status}`);
  if (argv.includes('--wait')) await waitForDeploy(id, d.id);
} else if (cmd === 'status') {
  const id = argv[1];
  const s = await render(`/services/${id}`);
  const [latest] = await render(`/services/${id}/deploys?limit=1`);
  console.log(`${s.name}  ${s.serviceDetails?.url}  region=${s.serviceDetails?.region} plan=${s.serviceDetails?.plan}`);
  if (latest) console.log(`latest deploy ${latest.deploy.id} ${latest.deploy.status} (${latest.deploy.commit?.id?.slice(0, 7) ?? 'manual'}) ${latest.deploy.finishedAt ?? ''}`);
} else if (cmd === 'env') {
  const id = argv[1];
  for (const pair of argv.slice(2).filter((a) => a.includes('='))) {
    const [k, ...v] = pair.split('=');
    await render(`/services/${id}/env-vars/${encodeURIComponent(k)}`, { method: 'PUT', body: { value: v.join('=') } });
    console.log(`set ${k}`);
  }
  console.log('Env changes apply on the next deploy: node render.mjs deploy ' + id);
} else {
  console.error('Commands: owners | create | deploy <id> [--wait] | status <id> | env <id> K=V ...');
  process.exit(1);
}
