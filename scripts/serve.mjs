/**
 * Static file server for local preview.
 *
 * Serves public/ with clean-URL resolution so /experience resolves to
 * experience/index.html — the same behaviour a static host with a
 * "directory index" rule gives.
 *
 *   node scripts/serve.mjs [port]
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'public');
const port = Number(process.argv[2] || 4321);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
};

async function resolve(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const target = path.join(base, path.normalize(clean).replace(/^(\.\.[/\\])+/, ''));

  if (!target.startsWith(base)) return null;

  try {
    const info = await stat(target);
    if (info.isDirectory()) {
      const index = path.join(target, 'index.html');
      await stat(index);
      return index;
    }
    return target;
  } catch {
    return null;
  }
}

const server = createServer(async (request, response) => {
  let file = await resolve(request.url || '/');

  // Clean-URL fallback: /experience -> /experience/index.html
  if (!file) {
    file = await resolve(path.join(request.url || '/', 'index.html'));
  }

  if (!file) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }

  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const body = await readFile(file);

  // Compress text responses the way a static host would, so the measured
  // transfer size matches production.
  const compressible = /^(text\/|application\/(javascript|json))/.test(type);
  const accept = request.headers['accept-encoding'] || '';
  const headers = {
    'content-type': type,
    'cache-control': 'no-cache',
    vary: 'Accept-Encoding',
  };

  let payload = body;
  if (compressible && /gzip/.test(accept)) {
    payload = gzipSync(body, { level: 9 });
    headers['content-encoding'] = 'gzip';
  } else if (compressible && /br/.test(accept)) {
    payload = brotliCompressSync(body, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    });
    headers['content-encoding'] = 'br';
  }

  headers['content-length'] = payload.length;
  response.writeHead(200, headers);
  response.end(payload);
});

server.listen(port, () => {
  console.log(`Serving public/ at http://localhost:${port}`);
});
