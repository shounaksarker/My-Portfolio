/**
 * Link check.
 *
 * Verifies that every link in the generated pages resolves, and that every
 * external link points at a live destination. No placeholder or dead links.
 *
 *   node scripts/check-links.mjs
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const BASE = process.env.BASE_URL || 'http://localhost:4321';

const PAGES = [
  path.join(publicDir, 'index.html'),
  path.join(publicDir, 'experience', 'index.html'),
];

const internal = new Set();
const external = new Set();

for (const page of PAGES) {
  const html = await readFile(page, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const value = match[1];
    if (value.startsWith('/')) {
      internal.add(value.split('#')[0] || '/');
    } else if (/^https?:/.test(value)) {
      external.add(value);
    }
  }
  // srcset holds a comma-separated list of candidates.
  for (const match of html.matchAll(/srcset="([^"]+)"/g)) {
    for (const candidate of match[1].split(',')) {
      const url = candidate.trim().split(/\s+/)[0];
      if (!url) continue;
      if (url.startsWith('/')) {
        internal.add(url.split('#')[0] || '/');
      } else if (/^https?:/.test(url)) {
        external.add(url);
      }
    }
  }
}

let failures = 0;

console.log('--- internal paths ---');
for (const route of [...internal].sort()) {
  const url = `${BASE}${route}`;
  let status = 0;
  try {
    const response = await fetch(url, { redirect: 'follow' });
    status = response.status;
  } catch (error) {
    status = 0;
    console.log(`  FAIL ${route} — ${error.message}`);
    failures += 1;
    continue;
  }
  const ok = status === 200;
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${status}  ${route}`);
}

console.log('\n--- external links ---');
for (const url of [...external].sort()) {
  let status = 0;
  let note = '';
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; portfolio-link-check)' },
    });
    status = response.status;
  } catch (error) {
    note = error.message;
  }
  // LinkedIn blocks automated requests with 999; a 999 means the URL is live
  // but the check was refused, which is not a broken link.
  const ok = status === 200 || status === 999 || (status >= 300 && status < 400);
  if (!ok) failures += 1;
  console.log(
    `  ${ok ? 'OK  ' : 'FAIL'} ${status}  ${url}${note ? ` — ${note}` : ''}`,
  );
}

console.log(`\n${failures === 0 ? 'All links resolve.' : `${failures} link(s) failed.`}`);
if (failures) process.exit(1);
