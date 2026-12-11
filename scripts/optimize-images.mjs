/**
 * Image optimiser.
 *
 * Produces AVIF and WebP thumbnails at the sizes the pages actually use,
 * keeps the original file as the fallback, and crops the presentation photo to
 * preserve the part that matters (Shounak and the screen, not the empty room).
 *
 *   node scripts/optimize-images.mjs
 */

import { readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'assets-source');
const imgDir = path.join(root, 'public', 'assets', 'img');

/** Each entry: source file, output widths, and how to crop the source. */
const TARGETS = [
  {
    source: 'esheba-presentation.png',
    name: 'esheba-presentation',
    widths: [720, 1200],
    // The important area is the right-hand side of the frame.
    crop: { extract: { left: 700, top: 0, width: 1219, height: 912 } },
  },
  {
    source: 'cert-javascript.jpeg',
    name: 'cert-javascript',
    widths: [480, 720],
    // Trim the white margin around the certificate so it fills the frame.
    crop: { extract: { left: 40, top: 30, width: 1692, height: 868 } },
  },
  {
    source: 'cert-react-basic.jpeg',
    name: 'cert-react-basic',
    widths: [480, 720],
    crop: { extract: { left: 40, top: 30, width: 1692, height: 868 } },
  },
  {
    source: 'cert-frontend-dev.jpeg',
    name: 'cert-frontend-dev',
    widths: [480, 720],
    crop: { extract: { left: 40, top: 30, width: 1714, height: 880 } },
  },
];

async function build(target) {
  const sourcePath = path.join(sourceDir, target.source);
  const source = sharp(sourcePath, { failOn: 'none' });

  let pipeline = source;
  if (target.crop) {
    const meta = await source.metadata();
    const ex = target.crop.extract;
    if (ex.left + ex.width <= meta.width) {
      pipeline = sharp(await readFile(sourcePath)).extract(ex);
    }
  }

  const outputs = [];
  for (const width of target.widths) {
    const base = pipeline.clone().resize({ width, withoutEnlargement: true });

    const avifPath = path.join(imgDir, `${target.name}-${width}.avif`);
    await base.clone().avif({ quality: 55, effort: 6 }).toFile(avifPath);
    outputs.push(avifPath);

    const webpPath = path.join(imgDir, `${target.name}-${width}.webp`);
    await base.clone().webp({ quality: 72, effort: 6 }).toFile(webpPath);
    outputs.push(webpPath);
  }

  for (const file of outputs) {
    const info = await stat(file);
    console.log(
      `${path.basename(file).padEnd(38)} ${(info.size / 1024).toFixed(1).padStart(7)} KB`,
    );
  }
}

for (const target of TARGETS) {
  await build(target);
}
