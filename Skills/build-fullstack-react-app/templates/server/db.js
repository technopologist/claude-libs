// Neon serverless Postgres. The Pool speaks the Postgres protocol over
// WebSockets (Node 22+ has a global WebSocket), which supports interactive
// transactions: needed to lock a resource and check availability before
// inserting a booking.
import { Pool } from '@neondatabase/serverless';
import { resources as seedResources } from './seed-resources.js';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add your Neon connection string to .env (see .env.example).');
  process.exit(1);
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// Neon suspends idle computes and drops their connections. An idle client's
// error is emitted on the pool; without a listener it would crash the process.
pool.on('error', (err) => console.error('Idle database client error:', err.message));

// numeric -> float8 so the JSON has numbers, not strings; camelCase for the client.
export const RESOURCE_COLUMNS = `
  id, name, category, description, emoji, color, capacity,
  price_per_slot::float8 AS "pricePerSlot", features`;

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Idempotent: runs on every boot. Creates tables if missing, applies
// one-off data migrations, and seeds the resources once. Make all schema
// changes here (CREATE ... IF NOT EXISTS, ALTER ... ADD COLUMN IF NOT EXISTS),
// not in separate migration files.
export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS resources (
      id             text PRIMARY KEY,
      name           text NOT NULL,
      category       text NOT NULL,
      description    text NOT NULL DEFAULT '',
      emoji          text,
      color          text,
      capacity       integer NOT NULL DEFAULT 1 CHECK (capacity > 0),
      price_per_slot numeric(10,2) NOT NULL CHECK (price_per_slot >= 0),
      features       jsonb NOT NULL DEFAULT '[]',
      active         boolean NOT NULL DEFAULT true
    );

    -- resource_name and unit_price are snapshots taken at booking time,
    -- so later edits to a resource don't rewrite past bookings.
    CREATE TABLE IF NOT EXISTS bookings (
      id            text PRIMARY KEY,
      customer_id   text NOT NULL,
      resource_id   text NOT NULL REFERENCES resources(id),
      resource_name text NOT NULL,
      unit_price    numeric(10,2) NOT NULL CHECK (unit_price >= 0),
      slots         integer NOT NULL CHECK (slots > 0),
      starts_at     timestamptz NOT NULL,
      ends_at       timestamptz NOT NULL CHECK (ends_at > starts_at),
      status        text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      contact       jsonb NOT NULL,
      payment       jsonb NOT NULL DEFAULT '{}',
      totals        jsonb NOT NULL,
      promo_code    text,
      notes         text NOT NULL DEFAULT '',
      created_at    timestamptz NOT NULL DEFAULT now(),
      cancelled_at  timestamptz
    );
    CREATE INDEX IF NOT EXISTS bookings_customer_idx ON bookings (customer_id, starts_at DESC);
    CREATE INDEX IF NOT EXISTS bookings_resource_time_idx
      ON bookings (resource_id, starts_at) WHERE status = 'confirmed';
  `);

  // One-off data migrations go here, each guarded so it is a no-op once
  // applied (check information_schema first, run inside withTransaction).

  const { rows } = await pool.query('SELECT count(*)::int AS n FROM resources');
  if (rows[0].n === 0) {
    await pool.query(
      `INSERT INTO resources (id, name, category, description, emoji, color, capacity, price_per_slot, features)
       SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(
         id text, name text, category text, description text, emoji text, color text,
         capacity int, price_per_slot numeric, features jsonb)`,
      [JSON.stringify(seedResources)]
    );
    console.log(`Seeded ${seedResources.length} resources.`);
  }
}
