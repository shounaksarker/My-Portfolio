/* =============================================================================
   serve.js — the whole site on this machine, with one command:

       node serve.js            then open http://localhost:5500/

   It does the two things Vercel does for the live site:
     1. Serves the page from public/.
     2. Answers Jarvis's questions by running api/ask.js, with the key from
        the .env file next to this one.

   Only the exact files listed below are ever served. A plain static server
   would hand out everything in the folder, including .env and the private
   notes in LOCAL_CONTENT_REVIEW.md. A new file in public/ must be added here.

   Options: --port 5500  --host 127.0.0.1  (this machine only, by default)
   ========================================================================== */
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var PUBLIC_DIR = path.join(__dirname, 'public');
var ENV_FILE = path.join(__dirname, '.env');

var ALLOWED_FILES = [
  '/index.html',
  '/styles.css',
  '/theme-dusk.css',
  '/theme-light.css',
  '/scenes.css',
  '/sections.css',
  '/places.css',
  '/motion.css',
  '/public-content.js',
  '/app.js',
  '/scenes.js',
  '/sections.js',
  '/terminal.js',
  '/jarvis.js',
  '/vendor/gsap.min.js',
  '/vendor/ScrollTrigger.min.js',
  '/vendor/lenis.min.js',
  /* Project cards: screenshots of the live apps, and the illustrations. */
  '/assets/shot-fintracker.jpg',
  '/assets/shot-prizebond.jpg',
  '/assets/project-fintracker.svg',
  '/assets/project-prizebond.svg',
  '/assets/project-eseba.svg',
  /* The picture shown with a shared link. */
  '/assets/share.jpg',
  /* The certificates in the Museum. */
  '/assets/cert-javascript.jpg',
  '/assets/cert-react.jpg',
  '/assets/cert-frontend.jpg',
  '/assets/cert-git.jpg',
  '/assets/cert-python.jpg',
  /* The résumé, linked from the terminal's `cv` command and Last Call. */
  '/assets/CV.pdf'
];

var CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf'
};

/* Reads NAME=value lines from .env. A value there wins over one already set in
 * the terminal, since .env is where the owner looks. It runs before every
 * question, so a key pasted while the server is running works at once. */
var fromTerminal = Object.assign({}, process.env);
var fromFile = [];
function loadEnv() {
  var text = '';
  try { text = fs.readFileSync(ENV_FILE, 'utf8'); } catch (e) { /* no .env: no AI */ }
  fromFile.forEach(function (name) {
    if (name in fromTerminal) process.env[name] = fromTerminal[name];
    else delete process.env[name];
  });
  fromFile = [];
  text.split(/\r?\n/).forEach(function (line) {
    var match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    var value = match && match[2].replace(/^(["'])(.*)\1$/, '$2');
    if (!value) return;
    process.env[match[1]] = value;
    fromFile.push(match[1]);
  });
}

loadEnv();
var ask = require('./api/ask.js');

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

function handle(req, res) {
  /* The address is compared as it arrived, before any file is touched, so
   * there is no path to climb out of public/ with. */
  var name = req.url.split('?')[0];
  if (name === '/api/ask' && req.method === 'POST') {
    loadEnv();
    ask(req, res);
    return;
  }
  if (name === '/') name = '/index.html';
  if ((req.method !== 'GET' && req.method !== 'HEAD') || ALLOWED_FILES.indexOf(name) === -1) {
    notFound(res);
    return;
  }
  fs.readFile(path.join(PUBLIC_DIR, name), function (error, data) {
    if (error) { notFound(res); return; }
    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[path.extname(name)] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

function option(name, fallback) {
  var at = process.argv.indexOf('--' + name);
  return at === -1 ? fallback : process.argv[at + 1];
}

var port = Number(option('port', 5500));
var host = option('host', '127.0.0.1');

var missing = ALLOWED_FILES.filter(function (name) { return !fs.existsSync(path.join(PUBLIC_DIR, name)); });
if (missing.length) {
  console.error('These files are missing from public/: ' + missing.join(', '));
  process.exit(1);
}

http.createServer(handle).on('error', function (error) {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port ' + port + ' is already in use. Stop the other server first, or add --port 5600.'
    : error.message);
  process.exit(1);
}).listen(port, host, function () {
  console.log('Site:   http://localhost:' + port + '/');
  console.log(process.env.TOKENHARBOR_API_KEY
    ? 'Jarvis: AI is on.'
    : 'Jarvis: no key in .env yet, so it uses the answers written by hand.');
  console.log('Press Ctrl+C to stop.');
});
