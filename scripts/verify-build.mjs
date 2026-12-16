#!/usr/bin/env node
/**
 * Post-build verification.
 *
 * Fails the deploy if the built site references a media file that is not
 * actually present in dist/. This is the check that would have caught a
 * missing texture, poster or video clip before it reached production.
 *
 * Usage: node scripts/verify-build.mjs [dist]
 */

import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const dist = path.resolve(process.argv[2] ?? 'dist');

const EXT = /\.(jpe?g|png|webp|gif|svg|mp4|webm|woff2?|css|js)$/i;

function fail(msg) {
  console.error(`  ✗ ${msg}`);
  failures.push(msg);
}

const failures = [];
const checked = new Set();

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

if (!existsSync(dist)) {
  console.error(`dist not found at ${dist}. Run the build first.`);
  process.exit(1);
}

console.log(`Verifying build in ${dist}`);

/* ---------- 1. required top-level files ---------- */

const required = ['index.html', '404.html', 'robots.txt', 'sitemap.xml', 'favicon.svg'];
for (const file of required) {
  if (existsSync(path.join(dist, file))) {
    console.log(`  ✓ ${file}`);
  } else {
    fail(`missing ${file}`);
  }
}

/* ---------- 2. every media reference resolves ---------- */

const files = await walk(dist);
const textFiles = files.filter((f) => /\.(html|css|js)$/i.test(f));

const referenced = new Map(); // filename -> where it was referenced

for (const file of textFiles) {
  const text = await readFile(file, 'utf8');
  // Matches "media/<file>" and './media/<file>' inside HTML attributes and JS strings.
  for (const m of text.matchAll(/media\/([A-Za-z0-9._-]+\.(?:jpe?g|png|webp|mp4|webm|svg))/g)) {
    const name = m[1];
    if (!referenced.has(name)) {
      referenced.set(name, path.relative(dist, file));
    }
  }
}

console.log(`\nChecking ${referenced.size} referenced media files`);

for (const [name, where] of referenced) {
  const target = path.join(dist, 'media', name);
  if (!existsSync(target)) {
    fail(`media/${name} referenced by ${where} does not exist`);
    continue;
  }
  const { size } = await stat(target);
  if (size === 0) {
    fail(`media/${name} is empty (0 bytes)`);
    continue;
  }
  checked.add(name);
}

/* ---------- 3. nothing absurdly large shipping to Pages ---------- */

const MAX_MB = 40;
for (const name of checked) {
  const { size } = await stat(path.join(dist, 'media', name));
  const mb = size / 1024 / 1024;
  if (mb > MAX_MB) {
    fail(`media/${name} is ${mb.toFixed(1)} MB (limit ${MAX_MB} MB)`);
  }
}

/* ---------- 4. hashed JS/CSS bundles exist ---------- */

const html = await readFile(path.join(dist, 'index.html'), 'utf8');
const bundles = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);

if (bundles.length === 0) {
  fail('index.html references no bundled assets — the build looks wrong');
}

for (const ref of bundles) {
  const rel = ref.replace(/^\.?\//, '').replace(/^.*?assets\//, 'assets/');
  const target = path.join(dist, rel);
  if (existsSync(target)) {
    console.log(`  ✓ ${rel}`);
  } else {
    fail(`bundle ${rel} referenced but missing`);
  }
}

/* ---------- summary ---------- */

const totalMedia = [...checked].reduce((sum, n) => sum + (existsSync(path.join(dist, 'media', n)) ? 1 : 0), 0);

console.log('');
if (failures.length) {
  console.error(`VERIFY FAILED — ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`VERIFY OK — ${totalMedia} media files present, ${bundles.length} bundles present.`);
