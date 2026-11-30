#!/usr/bin/env node
// Creates (or drops) a database inside an existing Neon project, using any
// working connection string to that project as the admin connection.
// Lets one Neon project hold many apps: <slug> for production and
// <slug>_dev for local work, so local testing never touches live data.
//
// Run it from inside a project that has run `npm install` (it loads
// @neondatabase/serverless from the current directory):
//
//   node neon-db.mjs create court_club court_club_dev   # prints the new URLs
//   node neon-db.mjs list
//   node neon-db.mjs drop court_club_dev                 # asks nothing: be sure
//
// The admin connection string comes from $NEON_ADMIN_URL, else $DATABASE_URL.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [cmd, ...names] = process.argv.slice(2);
const adminUrl = process.env.NEON_ADMIN_URL || process.env.DATABASE_URL;
if (!adminUrl || !['create', 'drop', 'list'].includes(cmd)) {
  console.error('Usage: NEON_ADMIN_URL=postgresql://... node neon-db.mjs create|drop|list [db ...]');
  process.exit(1);
}

let Pool;
try {
  const require = createRequire(path.join(process.cwd(), 'noop.js'));
  ({ Pool } = await import(pathToFileURL(require.resolve('@neondatabase/serverless')).href));
} catch {
  console.error('Could not load @neondatabase/serverless from the current directory. Run this inside the app after npm install.');
  process.exit(1);
}

const pool = new Pool({ connectionString: adminUrl });
const urlFor = (db) => {
  const u = new URL(adminUrl);
  u.pathname = '/' + db;
  return u.toString();
};
const valid = (n) => /^[a-z][a-z0-9_]{0,62}$/.test(n);

try {
  if (cmd === 'list') {
    const { rows } = await pool.query("SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres' ORDER BY 1");
    rows.forEach((r) => console.log(r.datname));
  }
  for (const name of names) {
    if (!valid(name)) throw new Error(`Invalid database name "${name}" (lowercase letters, digits, underscores).`);
    if (cmd === 'create') {
      const { rows } = await pool.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
      if (rows.length) console.log(`exists   ${name}`);
      else {
        await pool.query(`CREATE DATABASE "${name}"`);
        console.log(`created  ${name}`);
      }
      console.log(`         DATABASE_URL=${urlFor(name)}`);
    } else if (cmd === 'drop') {
      await pool.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      console.log(`dropped  ${name}`);
    }
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
