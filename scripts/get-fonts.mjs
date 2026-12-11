/**
 * One-off helper: download the exact woff2 files we want from Google Fonts.
 *
 * For each family we ask for a specific weight/style and pick the latin (or
 * bengali) subset, so we never ship cyrillic/vietnamese glyphs we will never
 * render.
 *
 *   node scripts/get-fonts.mjs
 */

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'fonts');

/** Parse a Google Fonts stylesheet into @font-face records. */
function parseFaces(css) {
  const faces = [];
  const blocks = css.match(/@font-face\s*\{[^}]*\}/g) || [];
  for (const block of blocks) {
    const family = block.match(/font-family:\s*'([^']+)'/)?.[1];
    const style = block.match(/font-style:\s*([^;]+);/)?.[1]?.trim() || 'normal';
    const weight = block.match(/font-weight:\s*([^;]+);/)?.[1]?.trim() || '400';
    const url = block.match(/url\((https:[^)]+)\)/)?.[1];
    const range = block.match(/unicode-range:\s*([^;]+);/)?.[1]?.trim() || '';
    if (family && url) faces.push({ family, style, weight, url, range });
  }
  return faces;
}

async function fetchCss(query) {
  const res = await fetch(`https://fonts.googleapis.com/css2?family=${query}&display=swap`, {
    headers: { 'user-agent': UA },
  });
  if (!res.ok) throw new Error(`${query} -> HTTP ${res.status}`);
  return res.text();
}

/**
 * Google serves one file per (weight, style, subset). We pick the latin
 * subset by its unicode-range so the shipped file carries only the glyphs
 * this site can render.
 */
async function grab(query, { family, weight, style, out }) {
  const css = await fetchCss(query);
  const faces = parseFaces(css);
  const candidates = faces.filter(
    (face) => face.family === family && face.weight === String(weight) && face.style === style,
  );
  if (!candidates.length) {
    throw new Error(
      `no face for ${family} ${weight} ${style}. available: ${faces
        .map((f) => `${f.family}/${f.weight}/${f.style}`)
        .join(', ')}`,
    );
  }

  const latin = candidates.find((f) => f.range.includes('U+0000-00FF'));
  const target = latin || candidates[0];

  const res = await fetch(target.url, { headers: { 'user-agent': UA } });
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(path.join(outDir, out), buf);
  console.log(`${out.padEnd(38)} ${String(buf.length).padStart(7)} bytes  <- ${target.url.split('/').pop()}`);
  return { bytes: buf.length, url: target.url, range: target.range };
}

const jobs = [
  ['Caveat:wght@500;700', { family: 'Caveat', weight: 500, style: 'normal', out: 'caveat-500.woff2' }],
  ['Caveat:wght@500;700', { family: 'Caveat', weight: 700, style: 'normal', out: 'caveat-700.woff2' }],
  ['Hind+Siliguri:wght@400;600', { family: 'Hind Siliguri', weight: 400, style: 'normal', out: 'hindsiliguri-400.woff2' }],
  ['Hind+Siliguri:wght@400;600', { family: 'Hind Siliguri', weight: 600, style: 'normal', out: 'hindsiliguri-600.woff2' }],
  ['Instrument+Serif:ital@0;1', { family: 'Instrument Serif', weight: 400, style: 'normal', out: 'instrumentserif-400.woff2' }],
  ['Instrument+Serif:ital@0;1', { family: 'Instrument Serif', weight: 400, style: 'italic', out: 'instrumentserif-400-italic.woff2' }],
  ['Chakra+Petch:wght@500;700', { family: 'Chakra Petch', weight: 500, style: 'normal', out: 'chakrapetch-500.woff2' }],
  ['Chakra+Petch:wght@500;700', { family: 'Chakra Petch', weight: 700, style: 'normal', out: 'chakrapetch-700.woff2' }],
  // Permanent Marker — the marker-pen face for the education band's headings.
  // It gives the degree title actual voice at display size, which a refined
  // serif cannot.
  ['Permanent+Marker', { family: 'Permanent Marker', weight: 400, style: 'normal', out: 'permanentmarker-400.woff2' }],
  // Courier Prime — the typewriter face for the ruled paper sheet.
  ['Courier+Prime:wght@400;700', { family: 'Courier Prime', weight: 400, style: 'normal', out: 'courierprime-400.woff2' }],
  ['Courier+Prime:wght@400;700', { family: 'Courier Prime', weight: 700, style: 'normal', out: 'courierprime-700.woff2' }],
  // Bebas Neue — the condensed poster face for the lanyard badges.
  ['Bebas+Neue', { family: 'Bebas Neue', weight: 400, style: 'normal', out: 'bebasneue-400.woff2' }],
  // Archivo Black — the heavy slab face for the workbench.
  ['Archivo+Black', { family: 'Archivo Black', weight: 400, style: 'normal', out: 'archivoblack-400.woff2' }],
  // Press Start 2P — the pixel face for the arcade cabinet.
  ['Press+Start+2P', { family: 'Press Start 2P', weight: 400, style: 'normal', out: 'pressstart2p-400.woff2' }],
  // Playfair Display — the high-contrast serif for the gallery. Only the
  // regular weight is used on the site.
  ['Playfair+Display:wght@400', { family: 'Playfair Display', weight: 400, style: 'normal', out: 'playfairdisplay-400.woff2' }],
  // Share Tech Mono — the technical face for the contact window.
  ['Share+Tech+Mono', { family: 'Share Tech Mono', weight: 400, style: 'normal', out: 'sharetechmono-400.woff2' }],
];

await mkdir(outDir, { recursive: true });

const manifest = [];
let total = 0;
for (const [query, opts] of jobs) {
  const result = await grab(query, opts);
  total += result.bytes;
  manifest.push({ ...opts, url: result.url, range: result.range });
}
console.log(`\ntotal: ${(total / 1024).toFixed(1)} KB across ${jobs.length} files`);
console.log('\n--- manifest ---');
console.log(JSON.stringify(manifest, null, 2));
