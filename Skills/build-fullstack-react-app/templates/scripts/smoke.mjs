// End-to-end check of the running API. There is no unit-test suite; this
// is the verification step after every change and every deploy.
//
//   npm run smoke                               # against http://localhost:5173
//   npm run smoke -- https://your-app.onrender.com
//
// It books a real slot with customer ids starting "smoke-", fires parallel
// bookings at the same slot to prove the server can't double-book, cancels
// what it booked, and (when DATABASE_URL points at the same database)
// deletes its rows. It uses a few of the 20 bookings per 15 minutes the
// rate limiter allows per IP.
import { calcTotals } from '../src/utils/pricing.js';
import { DOMAIN } from '../src/config/domain.js';
import { addDays, todayIn } from '../src/utils/time.js';

const base = (process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://localhost:5173').replace(/\/$/, '');
const isRemote = !/localhost|127\.0\.0\.1/.test(base);
const run = `smoke-${Date.now().toString(36)}`;
let failures = 0;

function check(ok, label, detail = '') {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${!ok && detail ? `  -> ${detail}` : ''}`);
  if (!ok) failures++;
}

async function call(path, { method = 'GET', body, customer = `${run}-a`, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'X-Customer-Id': customer, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text, headers: res.headers };
}

const localDate = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: DOMAIN.timezone }).format(new Date(iso));
const contact = { name: 'Smoke Test', email: 'smoke@example.com', phone: '+1 555 0100' };
const bookingBody = (resourceId, start, extra = {}) => ({
  resourceId, start, slots: 1, contact, payment: { last4: '4242' }, notes: 'automated smoke test', ...extra,
});

console.log(`Smoke test against ${base} (customer prefix ${run})\n`);

// Basics
const health = await call('/api/health');
check(health.status === 200 && health.json?.ok, 'GET /api/health');
const unknown = await call('/api/does-not-exist');
check(unknown.status === 404 && unknown.json?.error, 'unknown /api route -> JSON 404', unknown.status);
const badJson = await call('/api/bookings', { method: 'POST', raw: '{not json', body: null });
check(badJson.status === 400, 'malformed JSON -> 400', badJson.status);
const badCustomer = await call('/api/bookings', { customer: 'x' });
check(badCustomer.status === 400, 'missing customer id -> 400', badCustomer.status);

const { json: resources } = await call('/api/resources');
check(Array.isArray(resources) && resources.length > 0, 'GET /api/resources returns resources');
if (!resources?.length) process.exit(1);
const resource = resources[0];
const missing = await call('/api/resources/nope-404');
check(missing.status === 404, 'unknown resource -> 404');

// Find a fully free slot, far enough out that cancellation is allowed.
const firstDay = Math.min(Math.ceil(DOMAIN.cancelCutoffHours / 24) + 1, DOMAIN.horizonDays);
let slot = null;
for (let d = firstDay; d <= DOMAIN.horizonDays && !slot; d++) {
  const date = addDays(todayIn(), d);
  const { json } = await call(`/api/resources/${resource.id}/availability?date=${date}`);
  slot = json?.slots?.find((s) => !s.past && s.remaining === resource.capacity) ?? null;
}
check(!!slot, `found a free slot for ${resource.id}`);
if (!slot) process.exit(1);
console.log(`       using ${resource.id} at ${slot.start}`);

const outOfRange = await call(`/api/resources/${resource.id}/availability?date=${addDays(todayIn(), DOMAIN.horizonDays + 1)}`);
check(outOfRange.status === 400, 'date beyond horizon -> 400', outOfRange.status);

const misaligned = new Date(new Date(slot.start).getTime() + 60_000).toISOString();
const bad = await call('/api/bookings', { method: 'POST', body: bookingBody(resource.id, misaligned) });
check(bad.status === 400, 'misaligned start time -> 400', `${bad.status} ${bad.json?.error}`);

// Concurrency: capacity + 2 simultaneous bookings for the same slot.
// Client-sent prices/totals must be ignored.
const attempts = resource.capacity + 2;
const results = await Promise.all(
  Array.from({ length: attempts }, (_, i) =>
    call('/api/bookings', {
      method: 'POST',
      customer: `${run}-${i}`,
      body: bookingBody(resource.id, slot.start, { price: 0.01, totals: { total: 0 } }),
    }).then((r) => ({ ...r, customer: `${run}-${i}` }))
  )
);
const won = results.filter((r) => r.status === 201);
const lost = results.filter((r) => r.status === 409);
check(won.length === resource.capacity && lost.length === attempts - resource.capacity,
  `${attempts} parallel bookings -> exactly ${resource.capacity} succeed`,
  results.map((r) => r.status).join(','));

const booking = won[0]?.json;
if (booking) {
  const expected = calcTotals([{ price: resource.pricePerSlot, qty: 1 }], null);
  // Compare per key: jsonb does not preserve key order.
  check(Object.keys(expected).every((k) => booking.totals[k] === expected[k]), 'server computed totals (client price ignored)',
    JSON.stringify(booking.totals));
  check(booking.resourceName === resource.name && booking.status === 'confirmed', 'booking snapshot + status');

  const after = await call(`/api/resources/${resource.id}/availability?date=${localDate(slot.start)}`);
  const full = after.json?.slots?.find((x) => x.start === slot.start);
  check(full?.remaining === 0, 'slot shows as full after booking', JSON.stringify(full));

  const mine = await call('/api/bookings', { customer: won[0].customer });
  check(mine.json?.some((b) => b.id === booking.id), 'owner sees booking in GET /api/bookings');
  const other = await call(`/api/bookings/${booking.id}`, { customer: `${run}-stranger` });
  check(other.status === 404, "another customer can't read it", other.status);
  const strangerCancel = await call(`/api/bookings/${booking.id}/cancel`, { method: 'POST', customer: `${run}-stranger` });
  check(strangerCancel.status === 404, "another customer can't cancel it", strangerCancel.status);
}

// Cancel everything this run booked, then confirm the slot is free again.
for (const w of won) {
  const c = await call(`/api/bookings/${w.json.id}/cancel`, { method: 'POST', customer: w.customer });
  check(c.status === 200 && c.json?.status === 'cancelled', `cancel ${w.json.id}`, `${c.status} ${c.json?.error}`);
}
if (won.length) {
  const again = await call(`/api/bookings/${won[0].json.id}/cancel`, { method: 'POST', customer: won[0].customer });
  check(again.status === 409, 'second cancel -> 409', again.status);
  const freed = await call(`/api/resources/${resource.id}/availability?date=${localDate(slot.start)}`);
  const s = freed.json?.slots?.find((x) => x.start === slot.start);
  check(s?.remaining === resource.capacity, 'slot is free again after cancelling', JSON.stringify(s));
}

// Production-only behaviour.
if (isRemote || process.argv.includes('--prod')) {
  const page = await call('/bookings');
  check(page.status === 200 && page.text.includes('<div id="root">'), 'SPA fallback serves index.html for client routes');
  check(!!page.headers.get('content-security-policy'), 'helmet CSP header present');
  const asset = page.text.match(/\/assets\/[^"]+\.js/)?.[0];
  if (asset) {
    const a = await fetch(base + asset);
    check(/immutable/.test(a.headers.get('cache-control') ?? ''), 'hashed assets cached immutable');
  }
}

// Remove this run's rows if we can reach the same database.
if (process.env.DATABASE_URL && !process.argv.includes('--keep')) {
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const { rowCount } = await pool.query("DELETE FROM bookings WHERE customer_id LIKE 'smoke-%'");
  await pool.end();
  console.log(`\n       deleted ${rowCount} smoke-test booking rows via DATABASE_URL${isRemote ? ' (if this is not the deployed database, the remote rows stay cancelled)' : ''}`);
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
