#!/usr/bin/env node
// Copies the booking-app template into a new directory and fills in names.
//
//   node scaffold.mjs <target-dir> --name "Court Club" --emoji "🎾" [--resources courts]
//
// Refuses to write into a non-empty directory. Deploy-time placeholders
// ({{LIVE_URL}}, {{RENDER_SERVICE_ID}}, {{GITHUB_REPO}}) are left in
// CLAUDE.md for you to fill after deploying; the script lists them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const templates = path.join(here, '..', 'templates');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const target = process.argv[2];
const name = arg('name');
if (!target || target.startsWith('--') || !name) {
  console.error('Usage: node scaffold.mjs <target-dir> --name "App Name" [--emoji "🎾"] [--slug app-name] [--resources courts]');
  process.exit(1);
}

const slug = arg('slug', name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
if (!/^[a-z][a-z0-9-]{1,40}$/.test(slug)) {
  console.error(`Slug "${slug}" must start with a letter and use a-z, 0-9 and dashes (pass --slug).`);
  process.exit(1);
}

const tokens = {
  APP_NAME: name,
  APP_SLUG: slug,
  APP_SLUG_DB: slug.replace(/-/g, '_'),
  APP_EMOJI: arg('emoji', '📅'),
  RESOURCE_PLURAL: arg('resources', 'resources'),
};

const dest = path.resolve(target);
if (fs.existsSync(dest) && fs.readdirSync(dest).filter((f) => f !== '.git').length > 0) {
  console.error(`${dest} is not empty. Pick a new directory.`);
  process.exit(1);
}

const TEXT = /\.(js|mjs|jsx|json|css|html|md|yaml|yml|example)$|^\.gitignore$/;
const leftover = new Set();
let count = 0;

function copy(src, out) {
  fs.mkdirSync(out, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(out, entry.name);
    if (entry.isDirectory()) {
      copy(from, to);
    } else if (TEXT.test(entry.name)) {
      let text = fs.readFileSync(from, 'utf8');
      text = text.replace(/\{\{([A-Z_]+)\}\}/g, (m, key) => (key in tokens ? tokens[key] : (leftover.add(`${m} in ${path.relative(dest, to)}`), m)));
      fs.writeFileSync(to, text);
      count++;
    } else {
      fs.copyFileSync(from, to);
      count++;
    }
  }
}

copy(templates, dest);
console.log(`Scaffolded ${count} files into ${dest}`);
console.log(`  name ${tokens.APP_NAME} · slug ${slug} · databases ${tokens.APP_SLUG_DB} (prod) and ${tokens.APP_SLUG_DB}_dev (local)`);
if (leftover.size) {
  console.log('\nFill these after deploying:');
  for (const l of leftover) console.log('  ' + l);
}
console.log(`\nNext: edit src/config/domain.js, src/utils/pricing.js and server/seed-resources.js for the domain, then npm install.`);
