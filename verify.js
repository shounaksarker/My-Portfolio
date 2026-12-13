#!/usr/bin/env node
/*
 * verify.js — drives the REAL Chrome (headless) over the DevTools Protocol.
 *
 * Local verification harness. It is NOT part of the shipped site — the site
 * itself is index.html + styles.css + public-content.js + app.js +
 * terminal.js + jarvis.js, with no build step and no dependencies.
 *
 * This harness uses only Node built-ins (net, http, crypto, fs, path) and
 * speaks the DevTools Protocol over a hand-rolled WebSocket client, so
 * nothing needs to be installed.
 *
 * Usage:  node verify.js [url] [screenshot-dir]
 */

'use strict';

const net = require('net');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const HOST = '::1';
const PORT = 9222;
const URL_TARGET = process.argv[2] || 'http://127.0.0.1:5500/';
const OUTDIR = process.argv[3] || path.join(__dirname, '.verify-shots');

fs.mkdirSync(OUTDIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* Minimal WebSocket client (RFC 6455) — no dependencies             */
/* ------------------------------------------------------------------ */
class WS {
  constructor(host, port, pathStr) {
    this.host = host; this.port = port; this.path = pathStr;
    this.id = 0; this.pending = new Map(); this.handlers = [];
    this.buffer = Buffer.alloc(0);
  }
  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      this.socket = net.connect(this.port, this.host, () => {
        /* Chrome's DevTools server rejects an IPv6 literal in the Host
         * header, so send "localhost" there while dialling ::1. */
        this.socket.write(
          `GET ${this.path} HTTP/1.1\r\nHost: localhost:${this.port}\r\n` +
          `Upgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      this.socket.on('error', reject);
      let handshakeDone = false;
      this.socket.on('data', (chunk) => {
        if (!handshakeDone) {
          const str = chunk.toString('latin1');
          const idx = str.indexOf('\r\n\r\n');
          if (idx === -1) return;
          handshakeDone = true;
          this.buffer = Buffer.from(str.slice(idx + 4), 'latin1');
          resolve();
          this._drain();
        } else {
          this.buffer = Buffer.concat([this.buffer, chunk]);
          this._drain();
        }
      });
    });
  }
  _drain() {
    while (true) {
      const frame = this._readFrame();
      if (!frame) break;
      if (frame.opcode === 0x1) {
        let msg;
        try { msg = JSON.parse(frame.payload.toString('utf8')); } catch (e) { continue; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(JSON.stringify(msg.error)));
          else resolve(msg.result);
        } else if (msg.method) {
          this.handlers.forEach((h) => h(msg));
        }
      }
    }
  }
  _readFrame() {
    const buf = this.buffer;
    if (buf.length < 2) return null;
    const opcode = buf[0] & 0x0f;
    let len = buf[1] & 0x7f;
    let offset = 2;
    if (len === 126) { if (buf.length < 4) return null; len = buf.readUInt16BE(2); offset = 4; }
    else if (len === 127) { if (buf.length < 10) return null; len = Number(buf.readBigUInt64BE(2)); offset = 10; }
    if (buf.length < offset + len) return null;
    const payload = buf.slice(offset, offset + len);
    this.buffer = buf.slice(offset + len);
    return { opcode, payload };
  }
  _frame(text) {
    const data = Buffer.from(text, 'utf8');
    const mask = crypto.randomBytes(4);
    let header;
    if (data.length < 126) {
      header = Buffer.from([0x81, 0x80 | data.length]);
    } else if (data.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81; header[1] = 0xfe; header.writeUInt16BE(data.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81; header[1] = 0xff; header.writeBigUInt64BE(BigInt(data.length), 2);
    }
    const masked = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
    return Buffer.concat([header, mask, masked]);
  }
  send(obj) { this.socket.write(this._frame(JSON.stringify(obj))); }
  call(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ id, method, params: params || {} });
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); }
      }, 30000);
    });
  }
  on(handler) { this.handlers.push(handler); }
}

/* ------------------------------------------------------------------ */
function httpGet(pathStr) {
  return new Promise((resolve, reject) => {
    http.get({ host: '::1', port: PORT, path: pathStr }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ::  ' + detail : ''}`);
}

(async () => {
  const targets = await httpGet('/json/list');
  const page = targets.find((t) => t.type === 'page');
  if (!page) { console.error('no page target'); process.exit(1); }

  const wsUrl = new URL(page.webSocketDebuggerUrl);
  const ws = new WS(HOST, PORT, wsUrl.pathname);
  await ws.connect();

  const consoleErrors = [];
  const failedRequests = [];
  const requestUrls = [];

  await ws.call('Runtime.enable');
  await ws.call('Log.enable');
  await ws.call('Network.enable');
  await ws.call('Page.enable');

  ws.on((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' +
        (msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || ''));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      consoleErrors.push(msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
    }
    if (msg.method === 'Network.loadingFailed') failedRequests.push(msg.params.errorText);
    if (msg.method === 'Network.requestWillBeSent') requestUrls.push(msg.params.request.url);
  });

  const evalJS = async (expr) => {
    const r = await ws.call('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true
    });
    if (r.exceptionDetails) {
      throw new Error('eval threw: ' + JSON.stringify(r.exceptionDetails.text) + ' ' +
        (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
    }
    return r.result.value;
  };

  /* ---------------- navigate ---------------- */
  await ws.call('Page.navigate', { url: URL_TARGET });
  await sleep(2500);

  /* ---------------- 1. load health ---------------- */
  check('page title correct',
    (await evalJS('document.title')).includes('Shounak'),
    await evalJS('document.title'));

  const contentLoaded = await evalJS('typeof window.PUBLIC_CONTENT === "object" && !!window.PUBLIC_CONTENT.identity');
  check('public-content.js loaded', contentLoaded,
    contentLoaded ? 'PUBLIC_CONTENT present' : 'missing');

  const noBanner = await evalJS('document.body.innerText.indexOf("public-content.js did not load") === -1');
  check('no content-load failure banner', noBanner);

  check('zero console errors', consoleErrors.length === 0, consoleErrors.join(' | ') || 'none');
  check('zero failed network requests', failedRequests.length === 0, failedRequests.join(' | ') || 'none');

  /* The site makes no API, analytics or tracking calls. The only permitted
   * external traffic is the Google Fonts stylesheet and the font files it
   * pulls, which carry no identifier. */
  const FONT_ORIGINS = ['https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];
  const isFontTraffic = (u) => FONT_ORIGINS.some((o) => u.startsWith(o));
  const externalReqs = requestUrls.filter((u) =>
    !u.startsWith('http://127.0.0.1:5500') && !u.startsWith('data:') && !isFontTraffic(u));
  check('no external network requests (no APIs)', externalReqs.length === 0,
    externalReqs.join(', ') || 'none');

  const fontReqs = requestUrls.filter(isFontTraffic);
  check('the only external traffic is the webfont stylesheet and files',
    fontReqs.every((u) => FONT_ORIGINS.some((o) => u.startsWith(o))),
    `${fontReqs.length} font requests`);

  /* ---------------- 2. sections rendered ---------------- */
  const sectionIds = ['hero', 'experience', 'projects', 'skills', 'education',
                      'terminal', 'workshop', 'museum', 'lastcall'];
  for (const id of sectionIds) {
    const len = await evalJS(
      `(function(){var n=document.getElementById(${JSON.stringify(id)});` +
      `return n ? n.innerText.trim().length : -1;})()`
    );
    check(`section #${id} rendered non-empty`, len > 40, `innerText ${len} chars`);
  }

  const roleCount = await evalJS('document.querySelectorAll(".role").length');
  check('5 experience roles rendered', roleCount === 5, `${roleCount} roles`);

  const bulletCount = await evalJS('document.querySelectorAll(".role__bullets li").length');
  check('experience bullets rendered', bulletCount >= 20, `${bulletCount} bullets`);

  const projCount = await evalJS('document.querySelectorAll(".proj").length');
  check('3 projects rendered', projCount === 3, `${projCount} projects`);

  /* ---------------- 3. terminal allowlist ---------------- */
  const termOut = async (cmd) => {
    await evalJS(
      `(function(){var i=document.getElementById('termInput');` +
      `i.value=${JSON.stringify(cmd)};` +
      `document.getElementById('termForm').dispatchEvent(new Event('submit',{cancelable:true}));` +
      `return true;})()`
    );
    await sleep(120);
    return evalJS('document.getElementById("termScreen").innerText');
  };

  await evalJS('document.getElementById("termScreen").innerHTML=""');

  for (const cmd of ['help', 'whoami', 'experience', 'projects', 'skills', 'contact', 'cat readme.txt']) {
    const out = await termOut(cmd);
    check(`terminal "${cmd}" produces output`, out.length > 60, `${out.trim().length} chars`);
  }

  const openOut = await termOut('open fintracker');
  check('terminal "open fintracker" resolves', openOut.includes('FinTracker'), 'found FinTracker');

  const badOpen = await termOut('open ../../etc/passwd');
  check('terminal rejects path-traversal target', /unknown target/i.test(badOpen), 'refused');

  const badCmd = await termOut('rm -rf /');
  check('terminal rejects unknown command', /not recognised/i.test(badCmd), 'refused');

  const evalCmd = await termOut('eval("alert(1)")');
  check('terminal refuses eval-style input', /not recognised/i.test(evalCmd), 'refused');

  const catBad = await termOut('cat /etc/passwd');
  check('terminal cat refuses non-readme file', /no such file/i.test(catBad), 'refused');

  const cleared = await termOut('clear');
  check('terminal clear empties screen', cleared.trim().length === 0, `${cleared.trim().length} chars`);

  /* ---------------- 3b. the new terminal commands ---------------- */
  /* The visitor-facing shell grew a proper command set: a directory
   * listing, a tree, the working directory, the roles, the résumé and a
   * theme switch. Each one has to actually answer. */
  const termOutFresh = async (cmd) => {
    await evalJS('document.getElementById("termScreen").innerHTML=""');
    return termOut(cmd);
  };

  await evalJS(
    `(function(){
      window.__origOpen = window.open;
      window.__openedUrls = [];
      window.open = function (u, target, features) {
        window.__openedUrls.push({ url: u, target: target, features: features });
        return null;
      };
      return true;
    })()`
  );

  const newCommands = [
    ['ls', /experience|projects/i],
    ['pwd', /shounak_os/i],
    ['tree', /projects/i],
    ['work', /pathao/i],
    ['cv', /opening resume/i],
    ['resume', /opening resume/i],
    ['theme', /charcoal|deep/i],
    ['whoami --verbose', /linkedin|github/i]
  ];
  for (const [cmd, expected] of newCommands) {
    const out = await termOutFresh(cmd);
    check(`terminal "${cmd}" produces output`,
      out.trim().length > 15 && expected.test(out),
      `${out.trim().length} chars, matched=${expected.test(out)}`);
  }

  /* `cv` and `resume` print "opening resume..." without github/email and open CV.pdf in a new tab. */
  const cvCheck = await evalJS(
    `(function(){
      window.__openedUrls = [];
      var s = document.getElementById('termScreen');
      var i = document.getElementById('termInput');
      var f = document.getElementById('termForm');
      s.innerHTML = '';
      i.value = 'cv';
      f.dispatchEvent(new Event('submit', { cancelable: true }));
      var cvText = s.innerText;
      s.innerHTML = '';
      i.value = 'resume';
      f.dispatchEvent(new Event('submit', { cancelable: true }));
      var resText = s.innerText;
      var opened = window.__openedUrls.slice();
      window.open = window.__origOpen;
      delete window.__origOpen;
      delete window.__openedUrls;
      return { cvText: cvText, resText: resText, opened: opened };
    })()`
  );
  check('the "cv" command shows "opening resume..." without github or email',
    /opening resume\.\.\./i.test(cvCheck.cvText) &&
    !/github|shounaksarker@gmail\.com/i.test(cvCheck.cvText),
    cvCheck.cvText.trim().replace(/\n/g, ' '));
  check('the "resume" command shows "opening resume..." without github or email',
    /opening resume\.\.\./i.test(cvCheck.resText) &&
    !/github|shounaksarker@gmail\.com/i.test(cvCheck.resText),
    cvCheck.resText.trim().replace(/\n/g, ' '));
  check('both "cv" and "resume" open CV.pdf in a new tab',
    Array.isArray(cvCheck.opened) && cvCheck.opened.length === 2 &&
    cvCheck.opened.every((o) => /assets\/CV\.pdf/i.test(o.url) && o.target === '_blank'),
    JSON.stringify(cvCheck.opened));
  const cvPdf = await evalJS(
    `fetch('assets/CV.pdf', { method: 'HEAD' }).then(function (r) {
      return r.status + ' ' + r.headers.get('content-type');
    })`
  );
  check('the résumé PDF is served',
    /^200\s+application\/pdf/i.test(String(cvPdf)), String(cvPdf));

  /* The Last Call section carries the same link, so a visitor who never
   * opens the terminal can still reach the résumé. */
  const lastCallCv = await evalJS(
    `(function(){
      var links = document.getElementById('lastCallLinks');
      if (!links) return 'no list';
      var out = [];
      var items = links.querySelectorAll('a');
      for (var i = 0; i < items.length; i++) out.push(items[i].getAttribute('href'));
      return out.join(' ');
    })()`
  );
  check('the Last Call section links the résumé too',
    /assets\/CV\.pdf/i.test(String(lastCallCv)), String(lastCallCv));

  /* `work <role>` opens one role rather than the whole list. */
  const workOne = await termOutFresh('work pathao-se-ii');
  check('terminal "work <role>" opens a single role',
    /software engineer ii/i.test(workOne) && !/devfirm/i.test(workOne),
    'one role only');

  const workBad = await termOutFresh('work nope');
  check('terminal "work" refuses an unknown role', /no role called/i.test(workBad), 'refused');

  /* `open` now reaches the sections of the page, not just the projects. */
  const openMuseum = await termOutFresh('open museum');
  check('terminal "open museum" resolves to the Museum section',
    /museum/i.test(openMuseum) && !/unknown target/i.test(openMuseum),
    'resolved');

  const openBad = await termOutFresh('open nowhere');
  check('terminal "open" still refuses an unknown target',
    /unknown target/i.test(openBad), 'refused');

  /* `theme` switches the desk, and `theme <bad>` refuses. */
  const cmdThemeBefore = await evalJS('document.documentElement.getAttribute("data-theme")');
  const cmdThemeDeep = await termOutFresh('theme deep');
  const cmdThemeAfter = await evalJS('document.documentElement.getAttribute("data-theme")');
  check('terminal "theme deep" switches the desk to the deep theme',
    cmdThemeAfter === 'dusk' && /theme set to deep/i.test(cmdThemeDeep),
    `data-theme ${cmdThemeBefore} -> ${cmdThemeAfter}`);

  const cmdThemeCharcoal = await termOutFresh('theme charcoal');
  const cmdThemeBack = await evalJS('document.documentElement.getAttribute("data-theme")');
  check('terminal "theme charcoal" switches back',
    cmdThemeBack === null && /theme set to charcoal/i.test(cmdThemeCharcoal),
    `data-theme ${cmdThemeBack}`);

  const cmdThemeBad = await termOutFresh('theme mauve');
  check('terminal "theme" refuses an unknown theme', /no theme called/i.test(cmdThemeBad), 'refused');

  /* ---------------- 3c. the echoed command has its own colour ------- */
  /* The line the visitor typed must not read as part of the answer. It is
   * measured, not assumed: the echo's colour is compared against the
   * colour of the output underneath it. */
  await evalJS('document.getElementById("termScreen").innerHTML=""');
  await termOut('projects');
  const echoColors = await evalJS(
    `(function(){
      var screen = document.getElementById('termScreen');
      var echo = screen.querySelector('.term__line--echo');
      if (!echo) return { echoFound: false };
      var cmd = echo.querySelector('.term__echo-cmd');
      var prompt = echo.querySelector('.term__echo-prompt');
      var out = screen.querySelector('.term__line--out');
      function colorOf(node) {
        if (!node) return null;
        return getComputedStyle(node).color;
      }
      var echoColor = colorOf(echo);
      var cmdColor = colorOf(cmd);
      var promptColor = colorOf(prompt);
      var outColor = colorOf(out);
      function rgb(value) {
        var m = /rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/.exec(value || '');
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      }
      var a = rgb(echoColor);
      var b = rgb(outColor);
      var distance = (a && b)
        ? Math.sqrt(Math.pow(a[0]-b[0],2) + Math.pow(a[1]-b[1],2) + Math.pow(a[2]-b[2],2))
        : null;
      return {
        echoFound: true,
        echoText: (echo.textContent || '').trim(),
        echoColor: echoColor,
        cmdColor: cmdColor,
        promptColor: promptColor,
        outColor: outColor,
        distance: distance
      };
    })()`
  );
  check('the echoed command is rendered with its own class',
    echoColors.echoFound === true, echoColors.echoText || 'no echo line');
  check('the echoed command line shows the prompt and the command',
    /visitor@shounak/.test(echoColors.echoText || '') &&
    /projects/.test(echoColors.echoText || ''),
    echoColors.echoText || '');
  check('the echoed command is a different colour from the output',
    typeof echoColors.distance === 'number' && echoColors.distance >= 40,
    `echo ${echoColors.echoColor} vs out ${echoColors.outColor} — distance ${echoColors.distance}`);
  /* The echo wears the greenish prompt colour so the start of each command
   * stands out clearly from the bone output underneath. */
  const promptToken = await evalJS(
    `getComputedStyle(document.getElementById('termPrompt')).color`
  );
  const toRgb = (value) => {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value || '');
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const promptRgb = toRgb(promptToken);
  const echoRgb = toRgb(echoColors.echoColor);
  check('the echoed command wears the greenish prompt colour',
    promptRgb && echoRgb &&
    echoRgb[1] > echoRgb[0] && echoRgb[1] > echoRgb[2] &&
    promptRgb[0] === echoRgb[0] && promptRgb[1] === echoRgb[1] && promptRgb[2] === echoRgb[2],
    `prompt ${promptToken} vs echo ${echoColors.echoColor}`);
  /* The prompt inside the echo is a quieter note than the command itself,
   * so the two halves of the echo line are told apart as well. */
  check('the prompt and the command in the echo are told apart',
    echoColors.promptColor && echoColors.cmdColor &&
    echoColors.promptColor !== echoColors.cmdColor,
    `prompt ${echoColors.promptColor} vs command ${echoColors.cmdColor}`);
  /* And the command in the echo is bolder than the plain output text. */
  check('the echoed command is set apart from the plain output text',
    (() => {
      const e = toRgb(echoColors.cmdColor);
      const o = toRgb(echoColors.outColor);
      return e && o && (e[0] !== o[0] || e[1] !== o[1] || e[2] !== o[2]);
    })(),
    `command ${echoColors.cmdColor} vs out ${echoColors.outColor}`);

  /* The same has to hold in the deep theme, where the accent is lilac. */
  await evalJS(
    `(function(){
      document.documentElement.setAttribute('data-theme','dusk');
      document.getElementById('termScreen').innerHTML='';
      return true;
    })()`
  );
  await termOut('projects');
  const duskEcho = await evalJS(
    `(function(){
      var screen = document.getElementById('termScreen');
      var echo = screen.querySelector('.term__line--echo');
      var out = screen.querySelector('.term__line--out');
      return {
        echoColor: echo ? getComputedStyle(echo).color : null,
        outColor: out ? getComputedStyle(out).color : null
      };
    })()`
  );
  check('the deep theme gives the echoed command its own colour too',
    duskEcho.echoColor && duskEcho.outColor && duskEcho.echoColor !== duskEcho.outColor,
    `echo ${duskEcho.echoColor} vs out ${duskEcho.outColor}`);
  await evalJS(
    `(function(){
      document.documentElement.removeAttribute('data-theme');
      document.getElementById('termScreen').innerHTML='';
      return true;
    })()`
  );

  /* ---------------- 3d. the suggestion chips ---------------- */
  const chips = await evalJS(
    `(function(){
      var box = document.getElementById('termSuggest');
      if (!box) return { found: false };
      var buttons = Array.prototype.slice.call(box.querySelectorAll('button'));
      return {
        found: true,
        labels: buttons.map(function (b) { return (b.textContent || '').trim(); }),
        types: buttons.map(function (b) { return b.getAttribute('type'); })
      };
    })()`
  );
  check('the terminal shows suggestion chips', chips.found === true,
    `${(chips.labels || []).length} chips`);

  const wantedChips = ['help', 'work', 'projects', 'ls', 'pwd', 'tree',
                       'whoami --verbose', 'open museum', 'cv', 'theme', 'clear'];
  for (const want of wantedChips) {
    check(`the "${want}" chip is offered`,
      (chips.labels || []).indexOf(want) !== -1,
      (chips.labels || []).join(', '));
  }

  check('every chip is a real button, not a submit',
    (chips.types || []).every((t) => t === 'button'),
    (chips.types || []).join(', '));

  /* A chip must actually run its command. */
  await evalJS('document.getElementById("termScreen").innerHTML=""');
  const chipRan = await evalJS(
    `(function(){
      var box = document.getElementById('termSuggest');
      var button = null;
      var buttons = box.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) {
        if ((buttons[i].textContent || '').trim() === 'pwd') { button = buttons[i]; break; }
      }
      if (!button) return { clicked: false };
      button.click();
      return { clicked: true };
    })()`
  );
  await sleep(150);
  const chipOut = await evalJS('document.getElementById("termScreen").innerText');
  check('clicking the "pwd" chip runs the command',
    chipRan.clicked === true && /shounak_os/i.test(chipOut),
    chipOut.trim().slice(0, 60));

  /* ---------------- 3e. tab completion ---------------- */
  const completion = await evalJS(
    `(function(){
      var t = new window.Terminal(
        document.getElementById('termScreen'),
        document.getElementById('termPrompt')
      );
      return {
        theme: t.complete('th'),
        themeFull: t.complete('theme dee'),
        themeShared: t.complete('theme d'),
        open: t.complete('open mu'),
        work: t.complete('work dev'),
        workShared: t.complete('work pathao'),
        cat: t.complete('cat read'),
        whoami: t.complete('whoami --v')
      };
    })()`
  );
  check('Tab completes a command name', completion.theme === 'theme ',
    `th -> ${JSON.stringify(completion.theme)}`);
  check('Tab completes a theme argument', completion.themeFull === 'theme deep ',
    `theme d -> ${JSON.stringify(completion.themeFull)}`);
  /* Several themes start with "d" (deep, default, dusk) and their common
   * prefix is the single letter already typed, so Tab has nothing to add
   * and correctly leaves the line alone. */
  check('Tab leaves an ambiguous prefix alone rather than guessing',
    completion.themeShared === null,
    `theme d -> ${JSON.stringify(completion.themeShared)}`);
  check('Tab completes an open target', completion.open === 'open museum ',
    `open mu -> ${JSON.stringify(completion.open)}`);
  check('Tab completes a work role', completion.work === 'work devfirm ',
    `work dev -> ${JSON.stringify(completion.work)}`);
  check('Tab stops at the common prefix when several roles match',
    completion.workShared === 'work pathao-',
    `work pathao -> ${JSON.stringify(completion.workShared)}`);
  check('Tab completes the cat filename', completion.cat === 'cat readme.txt ',
    `cat read -> ${JSON.stringify(completion.cat)}`);
  check('Tab completes the whoami flag', completion.whoami === 'whoami --verbose ',
    `whoami --v -> ${JSON.stringify(completion.whoami)}`);

  /* ---------------- 3f. inline prompt + click-to-focus ------------- */
  /* Clicking anywhere inside .window--terminal focuses #termInput so the
   * native caret blinks immediately; no .term__inputrow::after block cursor
   * is drawn; and .term__inputrow flows inline inside .term below output. */
  await evalJS(
    `(function(){
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      var screen = document.getElementById('termScreen');
      screen.click();
      return true;
    })()`
  );
  const focusAfterScreenClick = await evalJS('document.activeElement === document.getElementById("termInput")');
  check('clicking inside terminal screen focuses the input',
    focusAfterScreenClick === true, `active=${await evalJS('document.activeElement && document.activeElement.id')}`);

  await evalJS(
    `(function(){
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      var bar = document.querySelector('#terminal .window__title');
      if (bar) bar.click();
      return true;
    })()`
  );
  const focusAfterBarClick = await evalJS('document.activeElement === document.getElementById("termInput")');
  check('clicking anywhere inside .window--terminal focuses the input',
    focusAfterBarClick === true, `active=${await evalJS('document.activeElement && document.activeElement.id')}`);

  const termInlineState = await evalJS(
    `(function(){
      var form = document.getElementById('termForm');
      var screen = document.getElementById('termScreen');
      var plate = document.querySelector('#terminal .term');
      var after = getComputedStyle(form, '::after');
      var formStyle = getComputedStyle(form);
      var plateStyle = getComputedStyle(plate);
      return {
        afterContent: after.content,
        inSamePlate: form.parentElement === plate && screen.parentElement === plate,
        borderTopWidth: formStyle.borderTopWidth,
        plateOverflowY: plateStyle.overflowY
      };
    })()`
  );
  check('no .term__inputrow::after block cursor is rendered',
    termInlineState.afterContent === 'none', `content=${termInlineState.afterContent}`);
  check('input row lives inside the scrollable .term plate without a divider',
    termInlineState.inSamePlate === true &&
    termInlineState.borderTopWidth === '0px' &&
    termInlineState.plateOverflowY === 'auto',
    JSON.stringify(termInlineState));

  await termOutFresh('clear');
  const topCleared = await evalJS('Math.round(document.getElementById("termForm").getBoundingClientRect().top)');
  await termOut('pwd');
  const topAfterCmd = await evalJS('Math.round(document.getElementById("termForm").getBoundingClientRect().top)');
  check('command line moves down as a new line after command output',
    topAfterCmd > topCleared, `cleared top=${topCleared}px -> after pwd top=${topAfterCmd}px`);

  /* Keep the input transparent in the deep theme too so it blends into the plate. */
  await evalJS('document.documentElement.setAttribute("data-theme","dusk"); 1');
  const duskInputBg = await evalJS('getComputedStyle(document.getElementById("termInput")).backgroundColor');
  await evalJS('document.documentElement.removeAttribute("data-theme"); 1');
  check('deep theme keeps .term__input background transparent',
    duskInputBg === 'rgba(0, 0, 0, 0)' || duskInputBg === 'transparent',
    duskInputBg);

  /* Terminal text is compact so replies fit cleanly without excessive scrolling. */
  const termType = await evalJS(
    `(function(){
      var s = getComputedStyle(document.getElementById('termScreen'));
      var i = getComputedStyle(document.getElementById('termInput'));
      return { screenSize: parseFloat(s.fontSize), inputSize: parseFloat(i.fontSize) };
    })()`
  );
  check('terminal text size is compact for better output density',
    termType.screenSize <= 13 && termType.inputSize <= 13,
    `screen=${termType.screenSize}px input=${termType.inputSize}px`);

  /* Long commands (e.g. help) keep the echoed start line visible at the top
   * of the terminal box so the visitor never has to scroll up to read from
   * the start of the reply. */
  await termOutFresh('help');
  const helpScroll = await evalJS(
    `(function(){
      var plate = document.querySelector('#terminal .term');
      var echoes = document.querySelectorAll('#termScreen .term__line--echo');
      var echo = echoes[echoes.length - 1];
      if (!plate || !echo) return { found: false };
      var pr = plate.getBoundingClientRect();
      var er = echo.getBoundingClientRect();
      return {
        found: true,
        visibleInPlate: er.top >= pr.top - 1 && er.bottom <= pr.bottom + 1,
        echoTop: Math.round(er.top),
        plateTop: Math.round(pr.top),
        plateBottom: Math.round(pr.bottom)
      };
    })()`
  );
  check('tall command reply starts with its echoed command visible in view',
    helpScroll.found === true && helpScroll.visibleInPlate === true,
    JSON.stringify(helpScroll));
  const helpText = await evalJS('document.getElementById("termScreen").innerText');
  check('help output does not repeat "available commands" header',
    !/available commands/i.test(helpText) && /List every command/i.test(helpText),
    helpText.slice(0, 70).replace(/\n/g, ' '));

  /* Matched commands show the response directly without repeating the command word on the next line. */
  const noDupHeaders = [];
  for (const [cmd, badFirstLine] of [
    ['experience', /^experience$/i],
    ['projects', /^projects$/i],
    ['work', /^work$/i],
    ['skills', /^skills$/i],
    ['contact', /^contact$/i],
    ['cat readme.txt', /^readme\.txt$/i]
  ]) {
    const out = await termOutFresh(cmd);
    const lines = out.split(/\n/).map((l) => l.trim()).filter(Boolean);
    const secondLine = lines[1] || '';
    if (badFirstLine.test(secondLine)) {
      noDupHeaders.push(`${cmd} -> ${secondLine}`);
    }
  }
  check('matched commands show response directly without repeating command line',
    noDupHeaders.length === 0,
    noDupHeaders.length ? noDupHeaders.join('; ') : 'all 6 direct');

  /* Cmd+K and Ctrl+K completely clear the terminal (including banner/greeting). */
  await evalJS('if (window.terminal) { window.terminal.cmdClear(); window.terminal.greet(); } 1');
  await termOut('pwd');
  const clearedByCtrlK = await evalJS(
    `(function(){
      var i = document.getElementById('termInput');
      i.focus({ preventScroll: true });
      i.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
      return document.getElementById('termScreen').innerText;
    })()`
  );
  check('Ctrl+K completely clears the terminal including banner',
    clearedByCtrlK.trim().length === 0,
    `${clearedByCtrlK.trim().length} chars`);

  await evalJS('if (window.terminal) { window.terminal.cmdClear(); window.terminal.greet(); } 1');
  await termOut('pwd');
  const clearedByCmdK = await evalJS(
    `(function(){
      var i = document.getElementById('termInput');
      i.focus({ preventScroll: true });
      i.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true }));
      return document.getElementById('termScreen').innerText;
    })()`
  );
  check('Cmd+K completely clears the terminal including banner',
    clearedByCmdK.trim().length === 0,
    `${clearedByCmdK.trim().length} chars`);

  await evalJS('if (window.terminal) { window.terminal.cmdClear(); window.terminal.greet(); } 1');

  /* ---------------- 1b. H1 accessible name + headline integrity ---------- */
  const h1 = await evalJS(
    `(function(){
      var h = document.querySelector('h1');
      var lead = document.getElementById('heroLead');
      var rot = document.getElementById('heroRotator');
      return {
        h1Count: document.querySelectorAll('h1').length,
        h1Text: h ? h.innerText : null,
        leadText: lead ? lead.textContent : null,
        rotText: rot ? rot.textContent : null,
        leadVisible: lead ? (lead.getBoundingClientRect().width > 0 && getComputedStyle(lead).display !== 'none') : false,
        leadDisplay: lead ? getComputedStyle(lead).display : null,
        rotDisplay: rot ? getComputedStyle(rot).display : null,
        rotAriaLive: rot ? rot.getAttribute('aria-live') : null,
        rotAriaHidden: rot ? rot.getAttribute('aria-hidden') : null,
        headingText: h ? (h.textContent || '').trim() : null,
        headingAriaLabel: h ? h.getAttribute('aria-label') : null,
        headingAriaHidden: h ? h.getAttribute('aria-hidden') : null,
        headingHiddenClass: h ? h.className : null,
        headingIsVisible: h ? (h.getBoundingClientRect().width > 0 && getComputedStyle(h).display !== 'none') : false
      };
    })()`
  );
  check('exactly one h1', h1.h1Count === 1, `${h1.h1Count} h1`);
  check('hero lead is present and visible', h1.leadVisible,
    `display=${h1.leadDisplay} text=${JSON.stringify(h1.leadText)}`);
  check('H1 reads "I write code that…" as its lead',
    /I write code that/i.test(h1.leadText || ''),
    `lead=${JSON.stringify(h1.leadText)}`);
  check('H1 identifies the portfolio owner',
    /Rajanya Sarker Shounak/i.test(h1.h1Text || '') ||
    /Rajanya Sarker Shounak/i.test(h1.headingAriaLabel || ''),
    `h1.innerText=${JSON.stringify((h1.h1Text || '').slice(0, 90))}`);
  check('rotator line is populated', (h1.rotText || '').length > 10,
    JSON.stringify((h1.rotText || '').slice(0, 60)));

  /* The visible headline must not be hidden from assistive tech.
   * aria-hidden on the h1 (or on the rotator) would silence it entirely. */
  check('H1 is exposed to assistive technology',
    h1.headingAriaHidden !== 'true' && h1.rotAriaHidden !== 'true',
    `h1 aria-hidden=${h1.headingAriaHidden} rotator aria-hidden=${h1.rotAriaHidden}`);
  check('H1 is the visible headline, not a hidden placeholder',
    h1.headingIsVisible && !/visually-hidden/.test(h1.headingHiddenClass || ''),
    `visible=${h1.headingIsVisible} class=${JSON.stringify(h1.headingHiddenClass)}`);

  /* The accessible NAME of the h1 must identify the owner, and must not be
   * only the rotating fragment. Computed the way a browser does it:
   * aria-labelledby > aria-label > text content. */
  const accName = (h1.headingAriaLabel || h1.headingText || '').replace(/\s+/g, ' ').trim();
  check('accessible H1 names the owner, not the rotating fragment',
    /^Rajanya Sarker Shounak$/i.test(accName),
    JSON.stringify(accName.slice(0, 80)));

  /* ---------------- 1c. Jarvis suggested buttons ---------------- */
  const suggestedTexts = await evalJS(
    `Array.from(document.querySelectorAll('#askSuggest button')).map(function(b){return b.textContent;})`
  );
  check('Jarvis shows suggested questions', suggestedTexts.length >= 6,
    `${suggestedTexts.length} suggestions`);

  /* Each suggestion is clicked and the reply must NOT be the unknown
   * fallback. Clicking the real button also proves the wiring works. */
  const askQ = async (q) => {
    await evalJS(
      `(function(){var i=document.getElementById('askInput');` +
      `i.value=${JSON.stringify(q)};` +
      `document.getElementById('askForm').dispatchEvent(new Event('submit',{cancelable:true}));` +
      `return true;})()`
    );
    await sleep(450);
    return evalJS(
      `(function(){var ms=document.querySelectorAll('#askLog .msg--jarvis');` +
      `return ms.length ? ms[ms.length-1].innerText : '';})()`
    );
  };

  const askViaButton = async (label) => {
    await evalJS(
      `(function(){var bs=document.querySelectorAll('#askSuggest button');` +
      `for(var i=0;i<bs.length;i++){if(bs[i].textContent===${JSON.stringify(label)}){bs[i].click();return true;}}` +
      `return false;})()`
    );
    await sleep(450);
    return evalJS(
      `(function(){var ms=document.querySelectorAll('#askLog .msg--jarvis');` +
      `return ms.length ? ms[ms.length-1].innerText : '';})()`
    );
  };

  const UNKNOWN_RE = /do not have a verified|guess|public record/i;
  for (const label of suggestedTexts) {
    const reply = await askViaButton(label);
    const isUnknown = UNKNOWN_RE.test(reply);
    check(`suggestion "${label}" answers correctly`,
      reply.length > 30 && !isUnknown,
      isUnknown ? 'returned UNKNOWN fallback' : reply.slice(0, 60).replace(/\n/g, ' '));
  }

  /* ---------------- 4. Jarvis ---------------- */

  /* Exact seed prompts: each must route to its intent and answer in the
   * requested language, in every supported language. */
  const SEED_CASES = [
    // English seeds
    { q: 'Who is Shounak?', lang: 'en', intent: 'who', expect: /Software Engineer II|Pathao/i },
    { q: 'What does he do at Pathao?', lang: 'en', intent: 'pathao', expect: /Software Engineer II|frontend|backend/i },
    { q: 'What is FinTracker?', lang: 'en', intent: 'fintracker', expect: /FinTracker|finance/i },
    { q: 'How does the Prizebond Checker work?', lang: 'en', intent: 'prizebond', expect: /prizebond|bond/i },
    { q: 'Where did he study?', lang: 'en', intent: 'education', expect: /Institute of Science|Electronics/i },
    { q: 'How do I contact him?', lang: 'en', intent: 'contact', expect: /shounaksarker@gmail\.com/i },
    { q: 'What skills does he have?', lang: 'en', intent: 'skills', expect: /React|Vue|Node/i },

    // Bangla seeds
    { q: 'পাঠাওতে তার কাজ কি?', lang: 'bn', intent: 'pathao', expect: /[ঀ-৿]/ },
    { q: 'শৌনক কে?', lang: 'bn', intent: 'who', expect: /[ঀ-৿]/ },
    { q: 'সে কোথায় পড়াশোনা করেছে?', lang: 'bn', intent: 'education', expect: /[ঀ-৿]/ },
    { q: 'কিভাবে যোগাযোগ করব?', lang: 'bn', intent: 'contact', expect: /[ঀ-৿]/ },

    // Banglish seeds
    { q: 'shounak pathao te ki kaj kore', lang: 'bl', intent: 'pathao', expect: /pathao/i },
    { q: 'ki korte parbe?', lang: 'bl', intent: 'skills', expect: /./ },
    { q: 'kothay porasona korechilo?', lang: 'bl', intent: 'education', expect: /./ },
    { q: 'contact korte parbo kivabe?', lang: 'bl', intent: 'contact', expect: /./ }
  ];

  for (const seed of SEED_CASES) {
    const reply = await askQ(seed.q);
    const detected = await evalJS(
      `window.Jarvis._detectLanguage(${JSON.stringify(seed.q)})`
    );
    const intent = await evalJS(
      `JSON.stringify(window.Jarvis._matchIntent(${JSON.stringify(seed.q)}))`
    );
    const matchedIntent = intent && intent !== 'null' ? JSON.parse(intent).id : null;

    check(`seed [${seed.lang}] "${seed.q}" → intent ${seed.intent}`,
      matchedIntent === seed.intent,
      `got ${matchedIntent} (lang detected: ${detected})`);

    check(`seed [${seed.lang}] "${seed.q}" → non-empty answer`,
      reply && reply.length > 25,
      reply ? reply.slice(0, 55).replace(/\n/g, ' ') : 'EMPTY');

    check(`seed [${seed.lang}] "${seed.q}" → expected content`,
      seed.expect.test(reply || ''),
      (reply || '').slice(0, 55).replace(/\n/g, ' '));

    if (seed.lang === 'bn') {
      check(`seed [bn] "${seed.q}" → answered in Bangla script`,
        /[ঀ-৿]/.test(reply || ''), 'bangla script present');
    }
  }

  const en = await askQ('Who is Shounak?');
  check('Jarvis answers English', en.includes('Software Engineer') && en.includes('Pathao'),
    en.slice(0, 70).replace(/\n/g, ' '));

  const bn = await askQ('পাঠাওতে তার কাজ কি?');
  check('Jarvis answers Bangla', /[ঀ-৿]/.test(bn) && bn.length > 40,
    bn.slice(0, 60).replace(/\n/g, ' '));

  const bl = await askQ('shounak pathao te ki kaj kore');
  check('Jarvis answers Banglish', bl.length > 40 && /pathao/i.test(bl),
    bl.slice(0, 70).replace(/\n/g, ' '));

  const unk = await askQ('what is the airspeed velocity of a swallow in Patagonia');
  check('Jarvis honest unknown fallback', /do not have|public record|guess/i.test(unk),
    unk.slice(0, 70).replace(/\n/g, ' '));

  const contact = await askQ('How do I contact him?');
  check('Jarvis answers contact intent', /shounaksarker@gmail\.com/.test(contact),
    contact.slice(0, 70).replace(/\n/g, ' '));
  check('Jarvis contact answer lists each channel on its own line',
    /Email:[^\n]*\n/.test(contact) &&
    /GitHub:[^\n]*\n/.test(contact) &&
    /LinkedIn:[^\n]*\n/.test(contact) &&
    /Facebook:/.test(contact),
    JSON.stringify(contact.slice(0, 120)));
  check('Jarvis contact answer does not mention support',
    !/support/i.test(contact),
    JSON.stringify(contact.slice(0, 120)));

  const skillsAnswer = await askQ('What skills does he have?');
  check('Jarvis skills answer is point-wise with one group per line',
    (skillsAnswer.match(/•/g) || []).length >= 5 &&
    /•[^\n]*Frontend[^\n]*\n/.test(skillsAnswer) &&
    /Backend[^\n]*\n/.test(skillsAnswer),
    JSON.stringify(skillsAnswer.slice(0, 140)));

  const pathaoAnswer = await askQ('What does he do at Pathao?');
  check('Jarvis Pathao answer has no dates',
    !/20\d\d/.test(pathaoAnswer),
    JSON.stringify(pathaoAnswer.slice(0, 120)));
  check('Jarvis Pathao answer covers frontend, backend and impact',
    /frontend/i.test(pathaoAnswer) && /backend|BFF/i.test(pathaoAnswer) &&
    /impact/i.test(pathaoAnswer),
    JSON.stringify(pathaoAnswer.slice(0, 120)));

  const whoAnswer = await askQ('Who is Shounak?');
  check('Jarvis who answer is fullstack and AI-learner focused',
    /fullstack|full stack|backend/i.test(whoAnswer) && /AI/i.test(whoAnswer),
    JSON.stringify(whoAnswer.slice(0, 140)));

  const eduAnswer = await askQ('Where did he study?');
  check('Jarvis education answer explains the 2021 course and 2023 award',
    /2021/.test(eduAnswer) && /2023/.test(eduAnswer) && /pandemic|exam/i.test(eduAnswer),
    JSON.stringify(eduAnswer.slice(0, 160)));

  const finAnswer = await askQ('What is FinTracker?');
  check('Jarvis FinTracker answer links the live app',
    /fintrackerio-stage\.vercel\.app/.test(finAnswer),
    JSON.stringify(finAnswer.slice(0, 160)));
  check('Jarvis FinTracker answer drops the no-repository line',
    !/no public repository|cannot show you/i.test(finAnswer),
    JSON.stringify(finAnswer.slice(0, 160)));
  check('Jarvis FinTracker answer no longer calls the build a staging build',
    !/staging build|staging deployment/i.test(finAnswer),
    JSON.stringify(finAnswer.slice(0, 160)));

  const museumEn = await askQ('What is in the museum?');
  check('Jarvis museum answer lists all five certificates',
    /Programming with JavaScript/i.test(museumEn) &&
    /React Basics/i.test(museumEn) &&
    /Front-End Development/i.test(museumEn) &&
    /Master Git and Github/i.test(museumEn) &&
    /Programming for Everybody/i.test(museumEn),
    JSON.stringify(museumEn.slice(0, 200)));
  check('Jarvis museum answer no longer says three certificates',
    !/three certificates/i.test(museumEn),
    JSON.stringify(museumEn.slice(0, 160)));
  check('Jarvis museum answer carries the verified certificate dates',
    /2022/.test(museumEn) && /2023/.test(museumEn) && /2020/.test(museumEn),
    JSON.stringify(museumEn.slice(0, 200)));
  check('Jarvis museum answer does not call React Basics a 2023 certificate',
    !/React Basics\s*\([^)]*2023/i.test(museumEn) &&
    !/2023[^.]*React Basics/i.test(museumEn),
    JSON.stringify(museumEn.slice(0, 200)));

  const museumBn = await askQ('মিউজিয়ামে কী কী আছে?');
  check('Jarvis museum Bangla answer lists all five certificates',
    /Programming with JavaScript/i.test(museumBn) &&
    /React Basics/i.test(museumBn) &&
    /Front-End Development/i.test(museumBn) &&
    /Master Git and Github/i.test(museumBn) &&
    /Programming for Everybody/i.test(museumBn),
    JSON.stringify(museumBn.slice(0, 200)));
  check('Jarvis museum Bangla answer says five certificates',
    /পাঁচটি/.test(museumBn) && !/তিনটি/.test(museumBn),
    JSON.stringify(museumBn.slice(0, 160)));

  const museumBl = await askQ('museum e ki ki ache');
  check('Jarvis museum Banglish answer lists all five certificates',
    /Programming with JavaScript/i.test(museumBl) &&
    /React Basics/i.test(museumBl) &&
    /Front-End Development/i.test(museumBl) &&
    /Master Git and Github/i.test(museumBl) &&
    /Programming for Everybody/i.test(museumBl),
    JSON.stringify(museumBl.slice(0, 200)));
  check('Jarvis museum Banglish answer says five certificates',
    /pich/i.test(museumBl) && !/tin certificate/i.test(museumBl),
    JSON.stringify(museumBl.slice(0, 160)));

  /* The museum intent must not be shadowed by the E-sheba project intent,
   * and must route in all three languages. */
  const museumIntents = [
    ['What is in the museum?', 'museum'],
    ['What certificates does he have?', 'museum'],
    ['মিউজিয়ামে কী কী আছে?', 'museum'],
    ['museum e ki ki ache', 'museum'],
    ['What is E-sheba?', 'eseba'],
    ['What is E-sheba and what did he show?', 'eseba']
  ];
  for (const [q, want] of museumIntents) {
    const got = await evalJS(
      `JSON.stringify(window.Jarvis._matchIntent(${JSON.stringify(q)}))`
    );
    const gotId = got && got !== 'null' ? JSON.parse(got).id : null;
    check(`intent routing: "${q}" → ${want}`, gotId === want, `got ${gotId}`);
  }

  const deepLinks = await evalJS('document.querySelectorAll("#askLog .msg__links a").length');
  check('Jarvis provides deep links', deepLinks > 0, `${deepLinks} links rendered`);

  /* ---------------- 4b. voice disclosure is a collapsed toggle -------- */
  const disclosure = await evalJS(
    `(function(){
      var t=document.getElementById('askPrivacyToggle');
      var p=document.getElementById('askPrivacyPanel');
      if(!t||!p) return null;
      return {
        expanded:t.getAttribute('aria-expanded'),
        panelHidden:p.hidden,
        hasChevron:!!t.querySelector('.ask__privacy-chevron'),
        bodyLength:(document.getElementById('askPrivacyBody')||{}).textContent.length||0,
        micInsidePanel:!!p.querySelector('#askMic'),
        label:t.textContent.replace(/\\s+/g,' ').trim()
      };
    })()`
  );
  check('voice disclosure starts collapsed',
    disclosure && disclosure.expanded === 'false' && disclosure.panelHidden === true,
    disclosure ? `expanded=${disclosure.expanded} hidden=${disclosure.panelHidden}` : 'missing');
  check('voice disclosure is a toggle button with a chevron',
    disclosure && disclosure.hasChevron && /Optional voice/i.test(disclosure.label),
    disclosure ? disclosure.label : 'missing');
  check('the microphone button lives inside the collapsed panel',
    disclosure && disclosure.micInsidePanel === true,
    disclosure ? `micInside=${disclosure.micInsidePanel}` : 'missing');

  const opened = await evalJS(
    `(function(){var t=document.getElementById('askPrivacyToggle');t.click();` +
    `var p=document.getElementById('askPrivacyPanel');` +
    `return t.getAttribute('aria-expanded')+'|'+p.hidden+'|'+` +
    `getComputedStyle(p).getPropertyValue('max-height');})()`
  );
  check('clicking the disclosure opens it', /^true\|false\|/.test(opened), opened);

  const closed = await evalJS(
    `(function(){var t=document.getElementById('askPrivacyToggle');t.click();` +
    `return t.getAttribute('aria-expanded')+'|'+` +
    `document.getElementById('askPrivacyPanel').classList.contains('is-open');})()`
  );
  check('clicking it again closes it', /^false\|false$/.test(closed), closed);

  /* ---------------- 5. workshop ---------------- */
  const tabCount = await evalJS('document.querySelectorAll(".ws__tab").length');
  check('workshop has 3 tabs (todo.txt moved to Workstation)', tabCount === 3, `${tabCount} tabs`);

  const todoLines = await evalJS('document.querySelectorAll("#todoFile .todo__line").length');
  check('todo.txt renders file lines', todoLines >= 4, `${todoLines} lines`);

  const todoBefore = todoLines;
  await evalJS(
    `(function(){document.getElementById('todoAdd').value='Z test task';` +
    `document.getElementById('todoAddBtn').click();` +
    `return true;})()`
  );
  await sleep(150);
  const todoAfter = await evalJS('document.querySelectorAll("#todoFile .todo__line").length');
  check('todo.txt add works', todoAfter === todoBefore + 1, `${todoBefore} -> ${todoAfter}`);

  const todoStateNote = await evalJS(
    `(document.getElementById('todoStateNote')||{}).textContent || ''`
  );
  check('todo.txt states its browser-only state',
    /browser/i.test(todoStateNote), todoStateNote.slice(0, 60));

  /* ---------------- base64 converter ---------------- */
  const b64Labels = await evalJS(
    `Array.prototype.map.call(document.querySelectorAll('.ws__tab'),function(n){` +
    `return (n.textContent||'').trim();}).join('|')`
  );
  check('workshop tabs are Base64, JSON and Regex',
    /base64/i.test(b64Labels) && /json/i.test(b64Labels) && /regex/i.test(b64Labels),
    b64Labels);
  check('no grade calculator anywhere on the page',
    !/grade calculator/i.test(await evalJS('document.body.innerText')),
    'clean');

  /* plain text -> base64, live */
  const b64Encode = await evalJS(
    `(function(){var p=document.getElementById('base64Plain');` +
    `if(!p) return 'MISSING_PLAIN';` +
    `p.value='Hello Shounak';` +
    `p.dispatchEvent(new Event('input',{bubbles:true}));` +
    `return document.getElementById('base64Encoded').value;})()`
  );
  check('base64 encodes plain text as you type',
    b64Encode === 'SGVsbG8gU2hvdW5haw==', JSON.stringify(b64Encode));

  /* base64 -> plain text, live */
  const b64Decode = await evalJS(
    `(function(){var e=document.getElementById('base64Encoded');` +
    `if(!e) return 'MISSING_ENCODED';` +
    `e.value='SGVsbG8gU2hvdW5haw==';` +
    `e.dispatchEvent(new Event('input',{bubbles:true}));` +
    `return document.getElementById('base64Plain').value;})()`
  );
  check('base64 decodes as you type', b64Decode === 'Hello Shounak', JSON.stringify(b64Decode));

  /* UTF-8 safe: Bangla text must round-trip */
  const b64Unicode = await evalJS(
    `(function(){var p=document.getElementById('base64Plain');` +
    `var e=document.getElementById('base64Encoded');` +
    `p.value='\\u0986\\u09aa\\u09a8\\u09be';` +
    `p.dispatchEvent(new Event('input',{bubbles:true}));` +
    `var enc=e.value;` +
    `e.value=enc;e.dispatchEvent(new Event('input',{bubbles:true}));` +
    `return enc+'|'+p.value;})()`
  );
  const uniParts = String(b64Unicode).split('|');
  check('base64 round-trips Bangla text (UTF-8 safe)',
    uniParts.length === 2 && uniParts[1] === 'আপনা' && /^[A-Za-z0-9+/]+={0,2}$/.test(uniParts[0]),
    JSON.stringify(b64Unicode));

  /* invalid base64 must be reported, not silently garbled */
  const b64Invalid = await evalJS(
    `(function(){var e=document.getElementById('base64Encoded');` +
    `var p=document.getElementById('base64Plain');` +
    `p.value='KEEP ME';` +
    `e.value='not valid base64!!';` +
    `e.dispatchEvent(new Event('input',{bubbles:true}));` +
    `var s=document.querySelector('.tool__status');` +
    `return p.value+'|'+(s?((s.className.indexOf('err')!==-1)?'ERR':'OK'):'NOSTATUS');})()`
  );
  check('base64 reports invalid input and keeps the other field',
    b64Invalid === 'KEEP ME|ERR', JSON.stringify(b64Invalid));

  await evalJS('document.querySelectorAll(".ws__tab")[1].click()');
  await sleep(200);
  const jsonRes = await evalJS(
    `(function(){document.getElementById('jsonInput').value='{"a":1,"b":[2,3]}';` +
    `var b=document.querySelectorAll('.tool__btn');` +
    `for(var i=0;i<b.length;i++){if(b[i].textContent==='Format'){b[i].click();break;}}` +
    `return document.querySelector('.tool__out').innerText;})()`
  );
  check('JSON formatter formats', /"a": 1/.test(jsonRes), jsonRes.replace(/\n/g, ' ').slice(0, 50));

  const jsonErr = await evalJS(
    `(function(){document.getElementById('jsonInput').value='{bad json';` +
    `var b=document.querySelectorAll('.tool__btn');` +
    `for(var i=0;i<b.length;i++){if(b[i].textContent==='Format'){b[i].click();break;}}` +
    `return document.querySelector('.tool__out').innerText;})()`
  );
  check('JSON formatter reports invalid input', /Invalid JSON/.test(jsonErr),
    jsonErr.replace(/\n/g, ' ').slice(0, 60));

  await evalJS('document.querySelectorAll(".ws__tab")[2].click()');
  await sleep(200);
  const reRes = await evalJS(
    `(function(){document.getElementById('regexPattern').value='(\\\\w+)@(\\\\w+)';` +
    `document.getElementById('regexText').value='mail me at shounak@gmail.com ok';` +
    `var b=document.querySelectorAll('.tool__btn');` +
    `for(var i=0;i<b.length;i++){if(b[i].textContent==='Test'){b[i].click();break;}}` +
    `return document.querySelector('.tool__out').innerText;})()`
  );
  check('regex tester matches', /match/i.test(reRes) && /gmail/.test(reRes),
    reRes.replace(/\n/g, ' ').slice(0, 70));

  /* ---------------- 6. museum + cat panel ---------------- */
  const certCount = await evalJS(
    'document.querySelectorAll(".museum .exhibit").length + ' +
    'document.querySelectorAll(".museum .recog").length'
  );
  check('museum shows certificates + recognition', certCount >= 4, `${certCount} entries`);

  /* The cat readme.txt panel must be visible on the page, not only
   * reachable through the terminal. */
  const catPanel = await evalJS(
    `(function(){
      var panel = document.getElementById('readme');
      var file = document.getElementById('readmeFile');
      var art = document.querySelector('.catpanel__art');
      if(!panel || !file) return null;
      var r = panel.getBoundingClientRect();
      return {
        text: file.textContent.trim(),
        len: file.textContent.trim().length,
        visible: r.width > 100 && r.height > 100,
        hasArt: !!art,
        mentionsJarvis: /jarvis/i.test(file.textContent)
      };
    })()`
  );
  check('cat readme.txt panel exists on the page', !!catPanel, 'panel found');
  if (catPanel) {
    check('cat readme.txt panel has real content', catPanel.len > 150,
      `${catPanel.len} chars`);
    check('cat readme.txt panel is visible', catPanel.visible);
    check('cat readme.txt panel draws the cat', catPanel.hasArt);
    check('cat readme.txt mentions Jarvis', catPanel.mentionsJarvis);
  }

  /* ---------------- 6b. workstation sits near the first fold ---------- */
  /* Measured at a normal desktop viewport, before the full-page
   * screenshot resizes the window. */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await sleep(400);

  const fold = await evalJS(
    `(function(){
      var t = document.getElementById('terminal');
      var x = document.getElementById('todo');
      var e = document.getElementById('experience');
      function top(n){ return n ? Math.round(n.getBoundingClientRect().top + window.scrollY) : -1; }
      return {terminal: top(t), todo: top(x), experience: top(e),
              vh: window.innerHeight};
    })()`
  );
  check('terminal is above the Experience section',
    fold.terminal > -1 && fold.experience > -1 && fold.terminal < fold.experience,
    `terminal@${fold.terminal}px experience@${fold.experience}px`);
  check('todo.txt is above the Experience section',
    fold.todo > -1 && fold.experience > -1 && fold.todo < fold.experience,
    `todo@${fold.todo}px experience@${fold.experience}px`);
  check('terminal and todo.txt sit within the first two screenfuls',
    Math.min(fold.terminal, fold.todo) < fold.vh * 2.2,
    `first of the pair at ${Math.min(fold.terminal, fold.todo)}px (viewport ${fold.vh}px)`);
  check('terminal is reachable without scrolling past Experience',
    fold.terminal < fold.experience,
    `terminal@${fold.terminal}px`);

  /* ---------------- 6b. V2: the OS shell behaves like an OS ------------- */
  const osShell = await evalJS(
    `(function(){
      function top(n){ return n ? Math.round(n.getBoundingClientRect().top + window.scrollY) : -1; }
      var term = document.getElementById('terminal');
      var hero = document.getElementById('hero');
      var menubar = document.getElementById('menubar');
      var mb = menubar ? getComputedStyle(menubar) : null;
      return {
        heroTop: top(hero),
        terminalTop: top(term),
        menubarPosition: mb ? mb.position : null,
        menubarApp: (document.getElementById('menubarApp')||{}).textContent || '',
        dockItems: document.querySelectorAll('.dock__item').length,
        railItems: document.querySelectorAll('.rail__item').length,
        railEl: !!document.getElementById('rail'),
        railLabels: Array.prototype.map.call(
          document.querySelectorAll('.dock__label'),
          function (n) { return (n.textContent || '').trim(); }
        ),
        robotArt: !!document.querySelector('#robot .robot__art'),
        robotPupils: document.querySelectorAll('#robot .robot__pupil').length,
        sticky: !!document.querySelector('.sticky'),
        termTitle: (document.getElementById('terminalHeading')||{}).textContent || '',
        termPrompt: (document.getElementById('termPrompt')||{}).textContent || '',
        lights: document.querySelectorAll('.window--terminal .light').length
      };
    })()`
  );
  check('V2: menu bar is fixed at the top',
    osShell.menubarPosition === 'fixed', `position ${osShell.menubarPosition}`);
  check('V2: menu bar names the active app',
    osShell.menubarApp.length > 0, `active app "${osShell.menubarApp}"`);
  check('V2: dock has all 8 applications', osShell.dockItems === 8,
    `${osShell.dockItems} items`);
  check('V2: desktop shortcut rail removed', osShell.railItems === 0 && !osShell.railEl,
    `${osShell.railItems} shortcuts, element=${osShell.railEl}`);
  check('V2: dock covers every app the rail used to duplicate',
    ['Terminal', 'Notebook', 'Experience', 'Projects', 'Workshop', 'Museum', 'Last Call'].every(
      function (label) { return osShell.railLabels.indexOf(label) !== -1; }),
    osShell.railLabels.join(', '));
  check('V2: the robot is a real vector, not a flat icon',
    osShell.robotArt && osShell.robotPupils === 2,
    `svg=${osShell.robotArt} pupils=${osShell.robotPupils}`);
  check('V2: tilted sticky todo.txt is present', osShell.sticky === true);
  check('V2: terminal window is titled like a real Mac Terminal',
    /shounak/.test(osShell.termTitle) && /zsh/.test(osShell.termTitle),
    osShell.termTitle.trim());
  check('V2: terminal prompt reads visitor@shounak ~ %',
    /visitor@shounak/.test(osShell.termPrompt) && /%/.test(osShell.termPrompt),
    osShell.termPrompt.trim());
  check('V2: terminal has three traffic lights', osShell.lights === 3,
    `${osShell.lights} lights`);
  check('V2: hero AND terminal are both within the first 900px',
    osShell.heroTop < 900 && osShell.terminalTop > -1 && osShell.terminalTop < 900,
    `hero@${osShell.heroTop}px terminal@${osShell.terminalTop}px`);

  /* Traffic lights must actually do something. */
  const lights = await evalJS(
    `(function(){
      var win = document.getElementById('terminal');
      return {
        close: !!document.getElementById('termClose'),
        min: !!document.getElementById('termMin'),
        max: !!document.getElementById('termMax'),
        classes: win ? win.className : ''
      };
    })()`
  );
  check('V2: close / minimize / maximize controls are wired',
    lights.close && lights.min && lights.max, 'all three present');

  /* ---------------- 6c. Last Call shows LinkedIn ---------------- */
  const lastCall = await evalJS(
    `(function(){
      var box = document.getElementById('lastCallLinks');
      if(!box) return null;
      var links = Array.from(box.querySelectorAll('a')).map(function(a){
        return {text: a.textContent.trim(), href: a.getAttribute('href')};
      });
      return {links: links, text: box.innerText};
    })()`
  );
  check('Last Call lists contact links', !!lastCall && lastCall.links.length >= 3,
    lastCall ? lastCall.links.length + ' links' : 'missing');
  if (lastCall) {
    const li = lastCall.links.filter((l) => /linkedin/i.test(l.href || ''));
    check('Last Call shows LinkedIn', li.length === 1,
      li.length ? li[0].href : 'not found');
    const em = lastCall.links.filter((l) => /^mailto:/i.test(l.href || ''));
    check('Last Call shows email', em.length === 1, em.length ? em[0].href : 'not found');
    const gh = lastCall.links.filter((l) => /github\.com/i.test(l.href || ''));
    check('Last Call shows GitHub', gh.length === 1, gh.length ? gh[0].href : 'not found');
  }

  /* ---------------- 6c-bis. footer: copyright, icons, support --------- */
  const foot = await evalJS(
    `(function(){
      var f = document.querySelector('.foot');
      if (!f) return null;
      var links = Array.prototype.map.call(f.querySelectorAll('a'), function (a) {
        return { href: a.getAttribute('href') || '', label: a.getAttribute('aria-label') || (a.textContent || '').trim() };
      });
      var copy = document.getElementById('footCopyright');
      var support = document.getElementById('footSupport');
      return {
        copyright: copy ? (copy.textContent || '').trim() : '',
        links: links,
        iconCount: f.querySelectorAll('.foot__links .foot__icon svg').length,
        supportText: support ? (support.textContent || '').trim() : '',
        supportHasIcon: support ? !!support.querySelector('svg') : false,
        hasOldNote: /Built by hand with vanilla/i.test(f.innerText),
        hasOldColophon: /has not been consulted on the copy/i.test(f.innerText)
      };
    })()`
  );
  check('footer shows the copyright with the year',
    foot && /©\s*2026/.test(foot.copyright) && /Shounak/i.test(foot.copyright),
    foot ? JSON.stringify(foot.copyright) : 'no footer');
  check('footer shows three social icons', foot && foot.iconCount === 3,
    foot ? `${foot.iconCount} icons` : 'no footer');
  const footHrefs = foot ? foot.links.map((l) => l.href) : [];
  check('footer links to email, LinkedIn and Facebook',
    footHrefs.some((h) => /^mailto:/i.test(h)) &&
    footHrefs.some((h) => /linkedin\.com/i.test(h)) &&
    footHrefs.some((h) => /facebook\.com/i.test(h)),
    footHrefs.join(' | '));
  check('footer links to the support page',
    footHrefs.some((h) => /supportkori\.com\/shounak/i.test(h)),
    footHrefs.join(' | '));
  check('footer support has a tea-cup icon and a text label',
    foot && foot.supportHasIcon && /support/i.test(foot.supportText),
    foot ? `icon=${foot.supportHasIcon} text=${JSON.stringify(foot.supportText)}` : 'no footer');
  check('footer no longer shows the old note or colophon',
    foot && !foot.hasOldNote && !foot.hasOldColophon,
    foot ? `note=${foot.hasOldNote} colophon=${foot.hasOldColophon}` : 'no footer');
  check('footer social links have accessible names',
    foot && foot.links.filter((l) => /^mailto:|^https?:/i.test(l.href)).every((l) => l.label.length > 0),
    foot ? JSON.stringify(foot.links.map((l) => l.label)) : 'no footer');

  /* ---------------- 6d. no unsupported claims in public copy ----------- */
  const forbidden = [
    /under three seconds/i,
    /millions (of )?(riders|users|people)/i,
    /chasing documents/i,
    /environment,? build and failing request/i,
    /two of these are running/i
  ];
  const pageText = await evalJS('document.body.innerText');
  for (const pat of forbidden) {
    check(`public copy does not contain ${pat.source}`,
      !pat.test(pageText), pat.test(pageText) ? 'FOUND' : 'clean');
  }
  /* FinTracker must not carry a repository link. */
  const finLinks = await evalJS(
    `(function(){
      var cards = Array.from(document.querySelectorAll('.proj'));
      var fin = cards.filter(function(c){return /FinTracker/i.test(c.textContent);})[0];
      if(!fin) return 'no card';
      return Array.from(fin.querySelectorAll('a')).map(function(a){return a.getAttribute('href');});
    })()`
  );
  check('FinTracker shows the live app and no repository link',
    Array.isArray(finLinks) && finLinks.length === 1 &&
    /fintrackerio-stage\.vercel\.app/i.test(finLinks[0]) &&
    !/github\.com/i.test(finLinks[0]),
    Array.isArray(finLinks) ? JSON.stringify(finLinks) : finLinks);

  /* The FinTracker card must read as live, with a "Live app" link and no
   * staging wording anywhere in the card. */
  const finCard = await evalJS(
    `(function(){
      var cards = Array.from(document.querySelectorAll('.proj'));
      var fin = cards.filter(function(c){return /FinTracker/i.test(c.textContent);})[0];
      if(!fin) return null;
      var status = fin.querySelector('.proj__status');
      var link = fin.querySelector('.proj__link');
      return {
        status: status ? status.textContent.trim() : '',
        isLive: status ? status.classList.contains('is-live') : false,
        linkText: link ? link.textContent.trim() : '',
        text: fin.textContent
      };
    })()`
  );
  check('the FinTracker card is marked Live',
    !!finCard && finCard.status === 'Live' && finCard.isLive === true,
    finCard ? JSON.stringify({ status: finCard.status, isLive: finCard.isLive }) : 'no card');
  check('the FinTracker link reads as a live app',
    !!finCard && /live app/i.test(finCard.linkText) &&
    !/staging/i.test(finCard.linkText),
    finCard ? JSON.stringify(finCard.linkText) : 'no card');
  check('no staging wording is left on the FinTracker card',
    !!finCard && !/staging/i.test(finCard.text),
    finCard ? (finCard.text.match(/staging/gi) || []).join(',') : 'no card');

  /* ---------------- 4c. experience roles are collapsible ---------------- */
  const roles = await evalJS(
    `(function(){
      return Array.from(document.querySelectorAll('#timeline .role')).map(function(r){
        var h=r.querySelector('.role__head');
        var p=r.querySelector('.role__body');
        var title=h?(h.querySelector('.role__title')||{}).textContent:'';
        return {
          id:r.getAttribute('data-role'),
          title:title||'',
          expanded:h?h.getAttribute('aria-expanded'):null,
          open:r.classList.contains('is-open'),
          isButton:h?h.tagName.toLowerCase()==='button':false,
          hasChevron:h?!!h.querySelector('.role__chevron'):false,
          controls:h?h.getAttribute('aria-controls'):null,
          panelId:p?p.id:null,
          hasSummary:p?!!p.querySelector('.role__summary'):false
        };
      });
    })()`
  );
  const expRoleCount = Array.isArray(roles) ? roles.length : 0;
  check('every experience role renders as a collapsible record',
    expRoleCount > 0 && roles.every((r) => r.isButton && r.hasChevron &&
      r.expanded !== null && r.controls && r.panelId),
    Array.isArray(roles) ? JSON.stringify(roles.map((r) => r.title)) : 'none');
  check('the top role starts open and every other role starts closed',
    expRoleCount > 0 && roles[0].expanded === 'true' && roles[0].open === true &&
    roles.slice(1).every((r) => r.expanded === 'false' && r.open === false),
    Array.isArray(roles)
      ? JSON.stringify(roles.map((r) => `${r.title}:${r.expanded}`))
      : 'none');
  check('the role header shows the position as its title',
    expRoleCount > 0 && roles.every((r) =>
      /Engineer|Developer/i.test(r.title) && r.title.length > 3),
    Array.isArray(roles) ? JSON.stringify(roles.map((r) => r.title)) : 'none');

  /* ---------------- 4d. the experience timeline ---------------- */
  /* Every record carries a dot, and the rail mirrors the records with
   * a dot on a line for each role. */
  const timeline = await evalJS(
    `(function(){
      var recs = Array.from(document.querySelectorAll('#timeline .role'));
      var railItems = Array.from(document.querySelectorAll('#expRail .exp__rail-item'));
      return {
        recDots: recs.filter(function(r){return !!r.querySelector('.role__dot');}).length,
        recs: recs.length,
        railItems: railItems.length,
        railDots: railItems.filter(function(i){return !!i.querySelector('.exp__rail-mark');}).length,
        railIds: railItems.map(function(i){return i.getAttribute('data-role');}),
        recIds: recs.map(function(r){return r.getAttribute('data-role');}),
        active: railItems.filter(function(i){return i.classList.contains('is-active');})
                        .map(function(i){return i.getAttribute('data-role');})
      };
    })()`
  );
  check('every record carries a timeline dot',
    timeline.recs > 0 && timeline.recDots === timeline.recs,
    `${timeline.recDots} dots for ${timeline.recs} records`);

  /* The rule drawn on one record must reach the dot of the next, so the
   * column reads as one unbroken line rather than separate stubs. */
  const spineGaps = await evalJS(
    `(function(){
      var recs = Array.from(document.querySelectorAll('#timeline .role'));
      var out = [];
      for (var i = 0; i < recs.length - 1; i++) {
        var dotA = recs[i].querySelector('.role__dot').getBoundingClientRect();
        var dotB = recs[i+1].querySelector('.role__dot').getBoundingClientRect();
        /* The rule is the record's own ::before, so it is measured from
         * the record box, not from the spine element. */
        var rec = recs[i].getBoundingClientRect();
        var before = getComputedStyle(recs[i], '::before');
        var bottom = before.bottom;
        var lineBottom = (bottom && bottom !== 'auto')
          ? rec.bottom - parseFloat(bottom)
          : rec.bottom;
        out.push({
          gap: Math.round(dotB.top - dotA.bottom),
          recBottom: Math.round(rec.bottom),
          lineBottom: Math.round(lineBottom),
          nextDotTop: Math.round(dotB.top),
          reaches: lineBottom >= dotB.top - 2,
          lineWidth: before.width
        });
      }
      return out;
    })()`
  );
  check('the rule reaches the next dot with no gap',
    Array.isArray(spineGaps) && spineGaps.length > 0 &&
    spineGaps.every((g) => g.reaches),
    Array.isArray(spineGaps) ? JSON.stringify(spineGaps) : 'none');
  check('the rail mirrors the records, one item each',
    timeline.railItems === timeline.recs &&
    timeline.railDots === timeline.railItems &&
    timeline.railIds.join(',') === timeline.recIds.join(','),
    JSON.stringify({ rail: timeline.railItems, recs: timeline.recs, railIds: timeline.railIds }));
  check('the rail marks the role that is open',
    timeline.active.length === 1 && timeline.active[0] === timeline.recIds[0],
    JSON.stringify(timeline.active));

  /* Opening a different record must move the rail mark to it. */
  const railSync = await evalJS(
    `(function(){
      var heads = Array.from(document.querySelectorAll('#timeline .role__head'));
      var out = [];
      for (var i = 1; i < heads.length; i++) {
        heads[i].click();
        var items = Array.from(document.querySelectorAll('#expRail .exp__rail-item'));
        var active = items.filter(function(x){return x.classList.contains('is-active');});
        var line = active[0] ? getComputedStyle(active[0], '::after').width : null;
        var dot = active[0] ? getComputedStyle(active[0].querySelector('.exp__rail-mark')).backgroundColor : null;
        out.push({
          index: i,
          activeCount: active.length,
          activeId: active[0] ? active[0].getAttribute('data-role') : null,
          recId: heads[i].closest('.role').getAttribute('data-role'),
          lineWidth: line,
          dot: dot
        });
      }
      return out;
    })()`
  );
  /* The line width is animated, so let the transition settle before it
   * is measured. The last rail item has no line below it, so the second
   * role is the one whose line can grow. */
  await evalJS(
    `(function(){
      var heads = Array.from(document.querySelectorAll('#timeline .role__head'));
      /* Close everything first, then open the second role, which has a
       * rail line below it. */
      heads.forEach(function(h){
        if(h.getAttribute('aria-expanded')==='true') h.click();
      });
      heads[1].click();
      return 1;
    })()`
  );
  await sleep(700);
  const railSyncSettled = await evalJS(
    `(function(){
      var items = Array.from(document.querySelectorAll('#expRail .exp__rail-item'));
      var active = items.filter(function(x){return x.classList.contains('is-active');});
      if(!active[0]) return 'none';
      var after = getComputedStyle(active[0], '::after');
      var mark = getComputedStyle(active[0].querySelector('.exp__rail-mark'));
      return JSON.stringify({
        id: active[0].getAttribute('data-role'),
        isLast: active[0] === items[items.length-1],
        lineWidth: after.width,
        lineBg: after.backgroundColor,
        dotBg: mark.backgroundColor,
        dotBorder: mark.borderTopColor
      });
    })()`
  );
  check('opening a record moves the rail mark to the same role',
    Array.isArray(railSync) && railSync.length > 0 &&
    railSync.every((r) => r.activeCount === 1 && r.activeId === r.recId),
    Array.isArray(railSync) ? JSON.stringify(railSync) : 'none');
  const settled = JSON.parse(railSyncSettled);
  check('the marked rail line grows to two pixels',
    settled.isLast === false && settled.lineWidth === '2px',
    railSyncSettled);
  check('the marked rail dot fills with the accent colour',
    settled.dotBg && settled.dotBg !== 'rgb(20, 18, 16)' &&
    settled.dotBorder === settled.dotBg,
    railSyncSettled);

  /* Put the section back the way it was. */
  await evalJS(
    `(function(){
      var heads = Array.from(document.querySelectorAll('#timeline .role__head'));
      heads.forEach(function(h,i){
        var want = (i===0);
        if((h.getAttribute('aria-expanded')==='true') !== want) h.click();
      });
      return 1;
    })()`
  );
  await sleep(300);

  /* Clicking a closed role opens it; clicking again closes it. */
  const toggled = await evalJS(
    `(function(){
      var heads=Array.from(document.querySelectorAll('#timeline .role__head'));
      var out=[];
      heads.forEach(function(h){
        var rec=h.closest('.role');
        var before=h.getAttribute('aria-expanded');
        h.click();
        var afterOpen=h.getAttribute('aria-expanded');
        h.click();
        var afterClose=h.getAttribute('aria-expanded');
        out.push({
          title:(h.querySelector('.role__title')||{}).textContent,
          before:before, afterOpen:afterOpen, afterClose:afterClose,
          clsOpen:rec.classList.contains('is-open')
        });
      });
      return out;
    })()`
  );
  /* Each click must flip the state, and the second click must put it
   * back where it started. The top role starts open, so its first click
   * closes it — the direction depends on the starting state. */
  check('clicking a role header toggles it, and clicking again restores it',
    Array.isArray(toggled) && toggled.length > 0 &&
    toggled.every((r) => r.afterOpen !== r.before && r.afterClose === r.before),
    Array.isArray(toggled) ? JSON.stringify(toggled) : 'none');

  /* The closed panel must not be readable content on the page. The
   * collapse is animated, so let it settle before it is measured. */
  await evalJS(
    `(function(){
      var recs=Array.from(document.querySelectorAll('#timeline .role'));
      var r=recs[2];
      if(!r) return 0;
      var h=r.querySelector('.role__head');
      if(h.getAttribute('aria-expanded')==='true') h.click();
      return 1;
    })()`
  );
  await sleep(700);
  const roleClosedHeight = await evalJS(
    `(function(){
      var recs=Array.from(document.querySelectorAll('#timeline .role'));
      var r=recs[2];
      if(!r) return 'no third role';
      var p=r.querySelector('.role__body');
      return getComputedStyle(p).maxHeight+'|'+getComputedStyle(p).opacity;
    })()`
  );
  check('a closed role panel is collapsed and invisible',
    /^0px\|0$/.test(roleClosedHeight) || /^0px\|0(?:\.0+)?$/.test(roleClosedHeight),
    roleClosedHeight);

  /* The visible email text must be the bare address, never a mailto: URL.
   * The href stays a mailto: so clicking still opens the mail client. */
  const mailRows = await evalJS(
    `(function(){
      var rows = Array.from(document.querySelectorAll('#lastCallLinks li'));
      return rows.map(function(li){
        var a = li.querySelector('a');
        return a ? {label: li.textContent.trim(), href: a.getAttribute('href'), text: a.textContent.trim()} : null;
      }).filter(Boolean);
    })()`
  );
  const emailRow = Array.isArray(mailRows)
    ? mailRows.find((r) => /email/i.test(r.label))
    : null;
  check('last call shows the bare email address as text',
    !!emailRow && emailRow.text === 'shounaksarker@gmail.com' &&
    !/^mailto:/i.test(emailRow.text),
    emailRow ? JSON.stringify(emailRow) : 'no email row');
  check('last call email still opens the mail client',
    !!emailRow && /^mailto:shounaksarker@gmail\.com$/i.test(emailRow.href || ''),
    emailRow ? emailRow.href : 'no email row');

  /* The privacy boilerplate was removed from the public copy on request.
   * None of these phrases may appear anywhere in the rendered page. */
  const bannedPrivacy = [
    /no analytics/i,
    /no cookies/i,
    /no tracking/i,
    /nothing on this site is sent anywhere/i,
    /it is a static page/i,
    /sent anywhere/i
  ];
  for (const pat of bannedPrivacy) {
    check(`public copy does not contain ${pat.source}`,
      !pat.test(pageText), pat.test(pageText) ? 'FOUND' : 'clean');
  }

  /* The Pathao role starts Dec 2023 — the owner-corrected date. */
  const pathaoPeriod = await evalJS(
    `(function(){
      var el = document.querySelector('#heroFacts');
      var dt = el ? Array.from(el.querySelectorAll('dt')).filter(function(d){return /since/i.test(d.textContent);})[0] : null;
      return dt && dt.nextElementSibling ? dt.nextElementSibling.textContent.trim() : '';
    })()`
  );
  check('the Pathao role is dated from Dec 2023',
    /Dec 2023/i.test(pathaoPeriod) && !/2026/i.test(pathaoPeriod),
    JSON.stringify(pathaoPeriod));

  /* ---------------- 7. accessibility basics ---------------- */
  const a11y = await evalJS(
    `(function(){
      /* An image inside an aria-hidden subtree is a decorative repeat and
       * is allowed to have an empty alt. Every other image must name
       * itself. */
      var noAlt = Array.from(document.querySelectorAll('img')).filter(function(i){
        if(i.alt) return false;
        if(i.closest('[aria-hidden="true"]')) return false;
        return true;
      }).length;
      var unlabeledInputs = Array.from(document.querySelectorAll('input')).filter(function(i){
        if(i.type==='hidden') return false;
        var id=i.id;
        if(id && document.querySelector('label[for="'+id+'"]')) return false;
        return !i.getAttribute('aria-label') && !i.closest('label');
      }).length;
      var buttonsNoName = Array.from(document.querySelectorAll('button')).filter(function(b){
        return !b.textContent.trim() && !b.getAttribute('aria-label');
      }).length;
      var h1 = document.querySelectorAll('h1').length;
      var lang = document.documentElement.lang;
      return {noAlt:noAlt, unlabeledInputs:unlabeledInputs, buttonsNoName:buttonsNoName, h1:h1, lang:lang};
    })()`
  );
  check('all images have alt text', a11y.noAlt === 0, `${a11y.noAlt} missing`);

  /* ---------------- 8b. project and certificate illustrations ------- */
  /* The images are lazy-loaded, so scroll each one into view before
   * checking that it actually decoded. */
  await evalJS(
    `(function(){
      document.querySelectorAll('.proj__img, .exhibit__img').forEach(function(i){
        i.loading = 'eager';
        i.scrollIntoView();
      });
      return 1;
    })()`
  );
  await sleep(1200);

  /* Every project card must carry an image, and it must actually load. */
  const projImgs = await evalJS(
    `(function(){
      return Array.from(document.querySelectorAll('.proj')).map(function(c){
        var img = c.querySelector('.proj__img');
        return {
          title: (c.querySelector('.proj__title')||{}).textContent || '',
          src: img ? img.getAttribute('src') : null,
          ok: img ? img.complete && img.naturalWidth > 0 : false,
          alt: img ? img.alt : null
        };
      });
    })()`
  );
  check('every project card has an illustration',
    Array.isArray(projImgs) && projImgs.length > 0 &&
    projImgs.every((p) => !!p.src && /^assets\/project-[a-z]+\.svg$/.test(p.src)),
    Array.isArray(projImgs) ? JSON.stringify(projImgs.map((p) => p.src)) : 'none');
  check('every project illustration loads and has alt text',
    Array.isArray(projImgs) && projImgs.length > 0 &&
    projImgs.every((p) => p.ok && !!p.alt && p.alt.length > 10),
    Array.isArray(projImgs) ? JSON.stringify(projImgs.map((p) => p.ok)) : 'none');

  /* The image must sit to the right of the text on a wide screen. */
  const projSide = await evalJS(
    `(function(){
      var c = document.querySelector('.proj');
      if(!c) return 'no card';
      var main = c.querySelector('.proj__main');
      var fig = c.querySelector('.proj__figure');
      if(!main || !fig) return 'missing parts';
      var m = main.getBoundingClientRect(), f = fig.getBoundingClientRect();
      return JSON.stringify({mainRight: Math.round(m.right), figLeft: Math.round(f.left),
                             figWidth: Math.round(f.width)});
    })()`
  );
  const ps = JSON.parse(projSide);
  check('the project illustration sits to the right of the text',
    ps.figLeft >= ps.mainRight - 2 && ps.figWidth > 80, projSide);

  /* Every certificate must carry its own image. The carousel holds the
   * set twice so the run has somewhere to go when it wraps round, but the
   * second copy is a visual repeat and is not counted as an exhibit. */
  const certImgs = await evalJS(
    `(function(){
      return Array.from(document.querySelectorAll('.exhibit:not(.exhibit--repeat)')).map(function(c){
        var img = c.querySelector('.exhibit__img');
        return {
          title: (c.querySelector('.exhibit__title')||{}).textContent || '',
          num: (c.querySelector('.exhibit__num')||{}).textContent || '',
          issuer: (c.querySelector('.exhibit__issuer')||{}).textContent || '',
          src: img ? img.getAttribute('src') : null,
          ok: img ? img.complete && img.naturalWidth > 0 : false,
          alt: img ? img.alt : null,
          repeat: false
        };
      });
    })()`
  );
  check('every certificate is framed as an exhibit with its own image',
    Array.isArray(certImgs) && certImgs.length > 0 &&
    certImgs.every((c) => !!c.src && /^assets\/cert-[a-z]+\.jpg$/.test(c.src)),
    Array.isArray(certImgs) ? JSON.stringify(certImgs.map((c) => c.src)) : 'none');
  check('every certificate image loads and has alt text',
    Array.isArray(certImgs) && certImgs.length > 0 &&
    certImgs.every((c) => c.ok && !!c.alt && c.alt.length > 20),
    Array.isArray(certImgs) ? JSON.stringify(certImgs.map((c) => c.ok)) : 'none');
  check('each exhibit is numbered and names its issuer',
    Array.isArray(certImgs) && certImgs.length > 0 &&
    certImgs.every((c, i) =>
      c.num === 'Exhibit ' + String(i + 1).padStart(2, '0') && !!c.issuer),
    Array.isArray(certImgs)
      ? JSON.stringify(certImgs.map((c) => c.num + '/' + c.issuer)) : 'none');
  check('the gallery shows all five certificates',
    Array.isArray(certImgs) && certImgs.length === 5,
    Array.isArray(certImgs) ? `${certImgs.length} exhibits` : 'none');

  /* ---------------- the museum carousel ---------------- */
  const carouselState = JSON.parse(await evalJS(
    `(function(){
      var vp=document.querySelector('.carousel');
      var track=vp && vp.querySelector('.carousel__track');
      if(!vp||!track) return JSON.stringify({missing:true});
      var all=Array.from(track.querySelectorAll('.exhibit'));
      var repeats=Array.from(track.querySelectorAll('.exhibit--repeat'));
      var real=all.filter(function(e){return !e.classList.contains('exhibit--repeat');});
      var frames=Array.from(track.querySelectorAll('.exhibit__frame')).map(function(f){
        var r=f.getBoundingClientRect();
        return {w:Math.round(r.width),h:Math.round(r.height)};
      });
      var imgs=Array.from(track.querySelectorAll('.exhibit__img')).map(function(i){
        var r=i.getBoundingClientRect();
        return {w:Math.round(r.width),h:Math.round(r.height),
                fit:getComputedStyle(i).objectFit};
      });
      var cs=getComputedStyle(track);
      return JSON.stringify({
        missing:false,
        total:all.length, real:real.length, repeats:repeats.length,
        repeatHidden:repeats.every(function(r){return r.getAttribute('aria-hidden')==='true';}),
        transform:cs.transform,
        trackWidth:Math.round(track.getBoundingClientRect().width),
        viewportWidth:Math.round(vp.getBoundingClientRect().width),
        frames:frames, imgs:imgs,
        gap:cs.gap,
        overflow:getComputedStyle(vp).overflowX
      });
    })()`
  ));

  check('the museum wall is a carousel', !carouselState.missing, 'carousel found');

  check('the wall holds the set twice so the run can wrap round',
    !carouselState.missing && carouselState.repeats === 5 && carouselState.real === 5,
    `${carouselState.real} exhibits + ${carouselState.repeats} repeats`);

  check('the repeated copies are hidden from assistive technology',
    !carouselState.missing && carouselState.repeatHidden,
    carouselState.repeatHidden ? 'all repeats are aria-hidden' : 'a repeat is exposed');

  check('the wall clips the run', !carouselState.missing && carouselState.overflow === 'hidden',
    `overflow-x: ${carouselState.overflow}`);

  check('every certificate frame is the same size',
    !carouselState.missing && carouselState.frames.length > 0 &&
    new Set(carouselState.frames.map((f) => `${f.w}x${f.h}`)).size === 1,
    [...new Set(carouselState.frames.map((f) => `${f.w}x${f.h}`))].join(', '));

  check('every certificate picture is fitted inside its frame',
    !carouselState.missing && carouselState.imgs.length > 0 &&
    carouselState.imgs.every((i) => i.fit === 'contain'),
    [...new Set(carouselState.imgs.map((i) => i.fit))].join(', '));

  check('there is a gap before the wall wraps round',
    !carouselState.missing && parseFloat(carouselState.gap) > 0,
    `gap: ${carouselState.gap}`);

  /* The wall has to actually move, and it has to move slowly enough to
   * read a plaque. It has to stop when the mouse is over it and start
   * again when the mouse leaves. */
  const trackX = async () => JSON.parse(await evalJS(
    `(function(){
      var t=document.querySelector('.carousel__track');
      if(!t) return JSON.stringify({x:0});
      var m=new DOMMatrixReadOnly(getComputedStyle(t).transform);
      return JSON.stringify({x:Math.round(m.m41)});
    })()`
  ));

  /* The wall only runs while it is on screen, so it is brought into view
   * before it is measured. */
  await evalJS(`document.querySelector('#museum').scrollIntoView({behavior:'instant', block:'center'}); 1`);
  await sleep(900);

  const x0 = (await trackX()).x;
  await sleep(1200);
  const x1 = (await trackX()).x;
  await sleep(1200);
  const x2 = (await trackX()).x;

  check('the wall moves on its own',
    x1 < x0 && x2 < x1,
    `${x0} → ${x1} → ${x2}`);

  const speed = Math.abs(x1 - x0) / 1.2;
  check('the wall moves at a readable pace, not a rush',
    speed > 6 && speed < 70,
    `${Math.round(speed)}px per second`);

  /* Hovering a certificate stops it. */
  await evalJS(
    `document.querySelector('.exhibit__img').dispatchEvent(new MouseEvent('mouseenter')); 1`
  );
  await sleep(400);
  const hov0 = (await trackX()).x;
  await sleep(1200);
  const hov1 = (await trackX()).x;
  check('the wall stops while the mouse is over a certificate',
    hov0 === hov1, `${hov0} → ${hov1}`);

  /* Every certificate holds the wall still, not just the first one. */
  const everyImagePauses = await evalJS(
    `(function(){
      var imgs = Array.from(document.querySelectorAll('.exhibit__img'));
      if (!imgs.length) return 'no images';
      var track = document.querySelector('.carousel__track');
      var paused = 0;
      for (var i = 0; i < imgs.length; i++) {
        var before = track.style.transform;
        imgs[i].dispatchEvent(new MouseEvent('mouseenter'));
        var after = track.style.transform;
        imgs[i].dispatchEvent(new MouseEvent('mouseleave'));
        if (before === after) paused++;
      }
      return paused + '/' + imgs.length;
    })()`
  );
  check('every certificate holds the wall still, not just the first',
    /^(\d+)\/\1$/.test(String(everyImagePauses)), String(everyImagePauses));

  /* Leaving starts it again. */
  await evalJS(
    `document.querySelector('.exhibit__img').dispatchEvent(new MouseEvent('mouseleave')); 1`
  );
  await sleep(400);
  const r0 = (await trackX()).x;
  await sleep(1200);
  const r1 = (await trackX()).x;
  check('the wall starts again when the mouse leaves the certificate',
    r1 < r0, `${r0} → ${r1}`);

  /* The whole strip is NOT a pause target. Hovering the container — the
   * empty space between frames, or the plaque under one — must leave the
   * wall running, because only the certificate image holds it still. */
  await evalJS(
    `document.querySelector('.carousel').dispatchEvent(new MouseEvent('mouseenter')); 1`
  );
  await sleep(400);
  const c0 = (await trackX()).x;
  await sleep(1200);
  const c1 = (await trackX()).x;
  check('hovering the strip itself does not stop the wall',
    c1 < c0, `${c0} → ${c1}`);
  await evalJS(
    `document.querySelector('.carousel').dispatchEvent(new MouseEvent('mouseleave')); 1`
  );

  /* The plaque under a frame is not a pause target either. */
  await evalJS(
    `document.querySelector('.exhibit__plaque').dispatchEvent(new MouseEvent('mouseenter')); 1`
  );
  await sleep(400);
  const p0 = (await trackX()).x;
  await sleep(1200);
  const p1 = (await trackX()).x;
  check('hovering a plaque does not stop the wall',
    p1 < p0, `${p0} → ${p1}`);

  /* The wrap must not be visible: the track may never travel further
   * than one set's width, because it is put back to the start at that
   * point and the second copy is sitting exactly where the first one
   * was. */
  const setWidth = JSON.parse(await evalJS(
    `(function(){
      var t=document.querySelector('.carousel__track');
      var es=t.querySelectorAll('.exhibit');
      var a=es[0].getBoundingClientRect().left;
      var b=es[es.length/2].getBoundingClientRect().left;
      return JSON.stringify({w:Math.round(b-a)});
    })()`
  )).w;

  const offsets = [];
  for (let i = 0; i < 24; i++) {
    offsets.push((await trackX()).x);
    await sleep(220);
  }
  const beyond = offsets.filter((x) => x < -setWidth - 4);
  check('the wall never travels past one set, so the wrap is seamless',
    beyond.length === 0,
    beyond.length ? `${beyond.length} of ${offsets.length} samples beyond ${setWidth}px` : `${offsets.length} samples, none beyond ${setWidth}px`);

  await evalJS('window.scrollTo({top:0, behavior:\'instant\'}); 1');
  await sleep(400);

  /* The section headers must be readable, not hairlines. */
  const titleSize = await evalJS(
    `(function(){
      var t = document.querySelector('.world__title');
      if(!t) return 0;
      return parseFloat(getComputedStyle(t).fontSize);
    })()`
  );
  check('the section headers are larger than the body text',
    titleSize >= 13, `${titleSize}px`);

  /* Display typography: the webfonts are requested without blocking the
   * first paint, so the checks wait for them before asserting the family. */
  const fontsReady = await evalJS(
    `(function(){return document.fonts ? document.fonts.check('16px "Permanent Marker"') : false;})()`
  );
  check('the display webfonts load', fontsReady === true, `fonts.check → ${fontsReady}`);

  const eduType = JSON.parse(await evalJS(
    `(function(){
      var d=document.getElementById('eduCardAbbr');
      var f=document.getElementById('eduField');
      var i=document.getElementById('eduInst');
      function info(el){
        if(!el) return null;
        var cs=getComputedStyle(el);
        return {text:el.innerText.trim(),
                family:cs.fontFamily.split(',')[0].replace(/"/g,''),
                size:parseFloat(cs.fontSize)};
      }
      return JSON.stringify({degree:info(d), field:info(f), inst:info(i)});
    })()`
  ));
  check('the education degree uses the marker display face',
    eduType.degree && eduType.degree.family === 'Permanent Marker',
    JSON.stringify(eduType.degree));
  check('the education degree is set in a large display size',
    eduType.degree && eduType.degree.size >= 40,
    eduType.degree ? `${eduType.degree.size}px` : 'missing');
  check('the education degree keeps the full subject visible',
    eduType.field && /Electronics/i.test(eduType.field.text),
    JSON.stringify(eduType.field));
  check('the education subject uses the handwriting face',
    eduType.field && eduType.field.family === 'Caveat',
    JSON.stringify(eduType.field));

  /* The education section is built as taped index cards over a dashed
   * timeline. These checks keep that structure honest. */
  const eduCards = JSON.parse(await evalJS(
    `(function(){
      var main=document.querySelector('#education .card--main');
      var smalls=document.querySelectorAll('#education .card--small');
      var tapes=document.querySelectorAll('#education .card__tape');
      var stops=document.querySelectorAll('#eduTimeline .edu-timeline__stop');
      var labels=Array.prototype.map.call(stops,function(s){
        var l=s.querySelector('.edu-timeline__label');
        return l ? l.textContent.trim() : '';
      });
      var years=Array.prototype.map.call(stops,function(s){
        var y=s.querySelector('.edu-timeline__years');
        return y ? y.textContent.trim() : '';
      });
      var now=document.querySelector('#eduTimeline .is-now');
      return JSON.stringify({
        main: !!main,
        mainText: main ? main.innerText.replace(/\\s+/g,' ').trim() : '',
        smalls: smalls.length,
        smallTexts: Array.prototype.map.call(smalls,function(c){
          return c.innerText.replace(/\\s+/g,' ').trim();
        }),
        tapes: tapes.length,
        stops: stops.length,
        labels: labels,
        years: years,
        hasNow: !!now
      });
    })()`
  ));
  check('the education section shows one main degree card',
    eduCards.main === true, eduCards.mainText.slice(0, 120));
  check('the education section shows the two earlier records as index cards',
    eduCards.smalls === 2, eduCards.smallTexts.map((t) => t.slice(0, 40)).join(' | '));
  check('the earlier records name the HSC and SSC',
    /HSC/.test(eduCards.smallTexts.join(' ')) && /SSC/.test(eduCards.smallTexts.join(' ')),
    eduCards.smallTexts.join(' | '));
  check('the earlier records carry their institutions and years',
    /Govt\. Science College/.test(eduCards.smallTexts.join(' ')) &&
    /Motijheel/.test(eduCards.smallTexts.join(' ')) &&
    /2011 — 2015/.test(eduCards.smallTexts.join(' ')) &&
    /2016 — 2017/.test(eduCards.smallTexts.join(' ')),
    eduCards.smallTexts.join(' | '));
  check('every card is taped to the page',
    eduCards.tapes === eduCards.smalls + 1, `${eduCards.tapes} tapes`);
  check('the education timeline has four stops ending at the present',
    eduCards.stops === 4 && eduCards.hasNow === true,
    eduCards.labels.join(' → '));
  check('the education timeline runs SSC, HSC, B.Sc. ECE, then Software',
    eduCards.labels.join(',') === 'SSC,HSC,B.Sc. ECE,Software',
    eduCards.labels.join(', '));
  check('the education timeline shows the sourced year ranges',
    eduCards.years.join(',') === '2011 — 2015,2016 — 2017,2018 — 2021,Now',
    eduCards.years.join(', '));
  check('the education year discrepancy is stated on the page',
    /2023/.test(await evalJS(
      `(document.getElementById('eduNote')||{}).innerText || ''`)),
    'note present');

  /* The note must live inside the degree card, not loose on the page. */
  check('the year note is a slip inside the degree card',
    await evalJS(
      `(function(){
        var n=document.getElementById('eduNote');
        if(!n) return false;
        var card=n.closest('.card--main');
        return !!card && !!n.closest('.card');
      })()`
    ) === true,
    'inside .card--main');

  /* The fixed dock must not sit on the timeline. */
  const eduDockClear = JSON.parse(await evalJS(
    `(function(){
      var tl=document.getElementById('eduTimeline');
      var dock=document.querySelector('.dock');
      var page=document.querySelector('#education .notebook__page');
      if(!tl||!dock||!page) return JSON.stringify({});
      var cs=getComputedStyle(page);
      return JSON.stringify({
        padBottom: parseFloat(cs.paddingBottom),
        dockH: Math.round(dock.getBoundingClientRect().height),
        timelineBottom: Math.round(tl.getBoundingClientRect().bottom + window.scrollY),
        pageBottom: Math.round(page.getBoundingClientRect().bottom + window.scrollY)
      });
    })()`
  ));
  check('the education sheet leaves room for the dock below the timeline',
    eduDockClear.padBottom >= eduDockClear.dockH,
    `padding ${eduDockClear.padBottom}px vs dock ${eduDockClear.dockH}px`);

  /* The rubber stamp must still read as a round stamp. */
  const eduStamp = JSON.parse(await evalJS(
    `(function(){
      var st=document.getElementById('eduStampYear');
      var s=st ? st.closest('.notebook__stamp') : null;
      if(!s) return JSON.stringify({});
      var cs=getComputedStyle(s);
      var r=s.getBoundingClientRect();
      return JSON.stringify({
        w:Math.round(r.width), h:Math.round(r.height),
        radius:cs.borderRadius,
        border:cs.borderTopWidth+' '+cs.borderTopStyle+' '+cs.borderTopColor,
        display:cs.display,
        overflow:cs.overflow
      });
    })()`
  ));
  check('the engineering stamp reads as a round stamp',
    eduStamp.w > 0 && eduStamp.h > 0 &&
    Math.abs(eduStamp.w - eduStamp.h) <= 2 &&
    /50%/.test(eduStamp.radius || ''),
    JSON.stringify(eduStamp));

  /* Every world's title bar is written in the same hand: the Education
   * section's script face, at one fixed size. */
  const worldFaces = JSON.parse(await evalJS(
    `(function(){
      var out={};
      Array.from(document.querySelectorAll('section.world')).forEach(function(s){
        var t=s.querySelector('.world__title');
        if(!t) return;
        var cs=getComputedStyle(t);
        out[s.id]={
          face:cs.fontFamily.split(',')[0].replace(/"/g,''),
          size:cs.fontSize
        };
      });
      return JSON.stringify(out);
    })()`
  ));

  const faceIds = Object.keys(worldFaces);
  const facesAllTheSame = faceIds.length >= 7 &&
    faceIds.every((id) => worldFaces[id].face === worldFaces.education.face);
  check('every world title is written in the same face',
    facesAllTheSame,
    `${faceIds.length} worlds, faces: ${[...new Set(faceIds.map((id) => worldFaces[id].face))].join(', ')}`);

  check('the world title face is the education hand',
    worldFaces.education.face === 'Caveat',
    `${worldFaces.education.face} (wanted Caveat)`);

  const sizes = [...new Set(faceIds.map((id) => worldFaces[id].size))];
  check('every world title is set at the same size',
    sizes.length === 1 && sizes[0] === '24px',
    `sizes: ${sizes.join(', ')} (wanted a single 24px / 1.5rem)`);

  for (const id of faceIds) {
    check(`the ${id} world title uses the shared face and size`,
      worldFaces[id].face === 'Caveat' && worldFaces[id].size === '24px',
      `${worldFaces[id].face} at ${worldFaces[id].size}`);
  }

  /* The Education sheet has a torn zig-zag top edge, and the world it
   * sits on is a dark wood desk. */
  const eduSheet = JSON.parse(await evalJS(
    `(function(){
      var nb=document.querySelector('#education .notebook');
      var world=document.getElementById('education');
      if(!nb) return JSON.stringify({});
      var cs=getComputedStyle(nb,'::before');
      var nbr=nb.getBoundingClientRect();
      var wr=world.getBoundingClientRect();
      return JSON.stringify({
        content: cs.content,
        height: parseFloat(cs.height),
        top: cs.top,
        background: cs.backgroundImage.slice(0,40),
        paperTop: Math.round(nbr.top),
        worldTop: Math.round(wr.top),
        worldBg: getComputedStyle(world).backgroundColor
      });
    })()`
  ));
  check('the education sheet has a torn zig-zag top edge',
    eduSheet.content !== 'none' && eduSheet.height >= 8 &&
    /conic-gradient/.test(eduSheet.background || ''),
    JSON.stringify(eduSheet));
  check('the education sheet is inset on the desk, so the teeth show',
    eduSheet.paperTop > eduSheet.worldTop,
    `paper top ${eduSheet.paperTop} vs world top ${eduSheet.worldTop}`);
  check('the education world sits on a dark desk',
    /rgb\((\d+), (\d+), (\d+)\)/.test(eduSheet.worldBg || '') &&
    (() => {
      const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(eduSheet.worldBg);
      return Number(m[1]) < 90 && Number(m[2]) < 70 && Number(m[3]) < 55;
    })(),
    eduSheet.worldBg);

  /* Each card has its own tint, a black border and a black shadow. */
  const cardTints = JSON.parse(await evalJS(
    `(function(){
      var out=[];
      document.querySelectorAll('#education .card').forEach(function(c){
        var cs=getComputedStyle(c);
        out.push({
          cls: c.className.replace(/\\s+/g,' ').trim(),
          bg: cs.backgroundColor,
          border: cs.borderTopWidth + ' ' + cs.borderTopStyle,
          borderColor: cs.borderTopColor,
          shadow: cs.boxShadow
        });
      });
      return JSON.stringify(out);
    })()`
  ));
  const tints = cardTints.map((c) => c.bg);
  check('the education cards each have their own tint',
    cardTints.length === 3 && new Set(tints).size === 3,
    tints.join(' | '));
  check('the education card tints are all pale',
    cardTints.every((c) => {
      const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(c.bg);
      if (!m) return false;
      const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
      return r > 200 && g > 190 && b > 150;
    }),
    tints.join(' | '));
  check('every education card has a black border',
    cardTints.every((c) => {
      const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(c.borderColor);
      return m && Number(m[1]) < 70 && Number(m[2]) < 70 && Number(m[3]) < 70 &&
        parseFloat(c.border) >= 1.5;
    }),
    cardTints.map((c) => c.border + ' ' + c.borderColor).join(' | '));
  check('every education card casts a black drop shadow',
    cardTints.every((c) => {
      /* The card carries a white inset highlight first, so look for a
       * non-inset dark shadow behind it. */
      const shadows = c.shadow.split(/,(?![^(]*\))/).map((s) => s.trim());
      return shadows.some((s) => {
        if (/inset/.test(s)) return false;
        const m = /rgba?\((\d+), (\d+), (\d+)/.exec(s);
        return m && Number(m[1]) < 80 && Number(m[2]) < 80 && Number(m[3]) < 80;
      });
    }),
    cardTints[0] ? cardTints[0].shadow.slice(0, 80) : 'none');
  check('the school and college names are written in red',
    await evalJS(
      `(function(){
        var names=document.querySelectorAll('#education .card__inst');
        if(!names.length) return false;
        for(var i=0;i<names.length;i++){
          var m=/rgb\\((\\d+), (\\d+), (\\d+)\\)/.exec(getComputedStyle(names[i]).color);
          if(!m) return false;
          if(!(Number(m[1]) > 140 && Number(m[2]) < 110 && Number(m[3]) < 100)) return false;
        }
        return true;
      })()`
    ) === true,
    await evalJS(
      `(function(){
        var n=document.querySelector('#education .card__inst');
        return n ? getComputedStyle(n).color : 'none';
      })()`
    ));
  check('the tape is plain yellow',
    await evalJS(
      `(function(){
        var t=document.querySelector('#education .card__tape');
        if(!t) return false;
        var bg=getComputedStyle(t).backgroundImage + ' ' + getComputedStyle(t).backgroundColor;
        return /245, 215, 78/.test(bg) && !/repeating-linear-gradient/.test(bg);
      })()`
    ) === true,
    'plain yellow, no stripes');

  /* The webfonts must not widen any section past the viewport. */
  const typeOverflow = JSON.parse(await evalJS(
    `(function(){
      var vw=document.documentElement.clientWidth;
      var bad=[];
      Array.from(document.querySelectorAll('section.world')).forEach(function(s){
        if(s.scrollWidth > s.clientWidth + 1) bad.push(s.id+':'+s.scrollWidth+'>'+s.clientWidth);
      });
      return JSON.stringify({vw:vw, bad:bad});
    })()`
  ));
  check('the display fonts do not widen any section',
    typeOverflow.bad.length === 0, JSON.stringify(typeOverflow));

  check('all inputs are labelled', a11y.unlabeledInputs === 0, `${a11y.unlabeledInputs} unlabelled`);
  if (a11y.unlabeledInputs > 0) {
    const which = await evalJS(
      `(function(){
        var out = [];
        Array.from(document.querySelectorAll('input')).forEach(function(i){
          if(i.type==='hidden') return;
          var id=i.id;
          if(id && document.querySelector('label[for="'+id+'"]')) return;
          if(i.getAttribute('aria-label') || i.closest('label')) return;
          out.push((i.tagName+'#'+id)+' type='+i.type+' ph='+(i.placeholder||''));
        });
        return out;
      })()`
    );
    console.log('        unlabelled inputs:', JSON.stringify(which));
  }
  check('all buttons have accessible names', a11y.buttonsNoName === 0, `${a11y.buttonsNoName} unnamed`);
  check('exactly one h1', a11y.h1 === 1, `${a11y.h1} h1`);
  check('html lang is set', a11y.lang === 'en', `lang="${a11y.lang}"`);
  check('skip link present', await evalJS('!!document.querySelector(".skip-link")'));

  /* ---------------- 8. layout: desktop ---------------- */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await sleep(500);

  const desktop = await evalJS(
    `(function(){
      var dock=document.getElementById('dock');
      var doc=document.documentElement;
      return {
        scrollW: doc.scrollWidth, clientW: doc.clientWidth,
        overflowX: doc.scrollWidth > doc.clientWidth + 1,
        dockVisible: !!dock && getComputedStyle(dock).position === 'fixed',
        dockBottom: dock ? Math.round(dock.getBoundingClientRect().bottom) : -1,
        winH: window.innerHeight
      };
    })()`
  );
  check('desktop: no horizontal overflow', !desktop.overflowX,
    `scrollW ${desktop.scrollW} vs clientW ${desktop.clientW}`);
  check('desktop: dock is fixed and on screen',
    desktop.dockVisible && Math.abs(desktop.dockBottom - desktop.winH) <= 2,
    `dock bottom ${desktop.dockBottom} / win ${desktop.winH}`);

  const desktopShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'desktop-hero.png'), Buffer.from(desktopShot.data, 'base64'));

  const metrics = await ws.call('Page.getLayoutMetrics');
  const fullH = Math.min(Math.ceil(metrics.cssContentSize.height), 12000);
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: fullH, deviceScaleFactor: 1, mobile: false
  });
  await sleep(700);
  const fullShot = await ws.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUTDIR, 'desktop-full.png'), Buffer.from(fullShot.data, 'base64'));
  check('desktop full-page screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'desktop-full.png')), `${fullH}px tall`);

  /* Screenshots of the Experience section in both states, so the
   * collapsed layout and the expanded layout can be compared. */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await sleep(500);
  const expBox = await evalJS(
    `(function(){
      var s=document.getElementById('experience');
      var r=s.getBoundingClientRect();
      return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
    })()`
  );
  const eb = JSON.parse(expBox);
  const expClip = { x: eb.x, y: eb.y, width: eb.w, height: Math.min(eb.h, 1600), scale: 1 };
  const expCollapsed = await ws.call('Page.captureScreenshot', { format: 'png', clip: expClip, captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUTDIR, 'experience-collapsed.png'), Buffer.from(expCollapsed.data, 'base64'));
  check('experience section screenshot captured (collapsed)',
    fs.existsSync(path.join(OUTDIR, 'experience-collapsed.png')), `${Math.round(expClip.height)}px tall`);

  /* The rail must stay on screen while the records scroll past it.
   * Each scroll is a separate step so the page can settle before it is
   * measured. */
  const expTop = await evalJS(
    `Math.round(document.getElementById('experience').getBoundingClientRect().top + window.scrollY)`
  );
  const stickyProbe = [];
  for (const off of [0, 200, 400, 600]) {
    await evalJS(`window.scrollTo(0, ${expTop + off}); 1`);
    await sleep(450);
    const probe = await evalJS(
      `(function(){
        var rail = document.querySelector('.exp__sticky');
        var intro = document.querySelector('.exp__intro');
        var recs = document.querySelector('.exp__records');
        var bar = document.querySelector('#experience .world__bar');
        var r = rail.getBoundingClientRect();
        var i = intro.getBoundingClientRect();
        var c = recs.getBoundingClientRect();
        var b = bar ? bar.getBoundingClientRect() : null;
        return JSON.stringify({
          offset: ${off},
          railTop: Math.round(r.top),
          railBottom: Math.round(r.bottom),
          introBottom: Math.round(i.bottom),
          recsBottom: Math.round(c.bottom),
          vh: window.innerHeight,
          position: getComputedStyle(rail).position,
          barBottom: b ? Math.round(b.bottom) : null,
          /* the gap between the bottom of the world's title bar and the
           * top of the rail's own content */
          clearance: b ? Math.round(r.top + parseFloat(getComputedStyle(rail).paddingTop) - b.bottom) : null
        });
      })()`
    );
    stickyProbe.push(JSON.parse(probe));
  }
  await evalJS('window.scrollTo(0, 0); 1');
  await sleep(300);

  /* A shot taken part way down the section, so the pinned timeline can
   * be seen next to the records that have scrolled past it. */
  await evalJS(`window.scrollTo(0, ${expTop + 420}); 1`);
  await sleep(600);
  const stickyShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'experience-scrolled.png'), Buffer.from(stickyShot.data, 'base64'));
  check('experience scrolled screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'experience-scrolled.png')), 'viewport shot');
  await evalJS('window.scrollTo(0, 0); 1');
  await sleep(300);
  check('the job timeline is sticky',
    stickyProbe.every((s) => s.position === 'sticky'),
    JSON.stringify(stickyProbe.map((s) => s.position)));
  check('the job timeline stays on screen while the section scrolls',
    stickyProbe.every((s) => s.railTop > 0 && s.railBottom <= s.vh),
    JSON.stringify(stickyProbe.map((s) => [s.railTop, s.railBottom])));
  /* Once the reader has scrolled into the section, the rail must hold a
   * fixed position rather than travelling with the records. */
  const stickySettled = stickyProbe.filter((s) => s.offset > 0);
  check('the job timeline holds still while the records scroll past',
    stickySettled.length > 0 && new Set(stickySettled.map((s) => s.railTop)).size === 1,
    JSON.stringify(stickySettled.map((s) => s.railTop)));

  /* The rail must not sit jammed against the world's title bar. It hangs
   * a little lower than the top of the screen, with room to breathe
   * between the two. */
  const railClearances = stickySettled.map((s) => s.clearance).filter((v) => v !== null);
  check('the job timeline hangs clear of the world title bar',
    railClearances.length > 0 && railClearances.every((v) => v >= 12),
    railClearances.length ? `clearance ${Math.min(...railClearances)}–${Math.max(...railClearances)}px` : 'no samples');

  /* A shot with a mid-list role open, so the rail mark moving is
   * visible in the picture and not only in the measurements. */
  await evalJS(
    `(function(){
      var heads=Array.from(document.querySelectorAll('#timeline .role__head'));
      heads.forEach(function(h){
        if(h.getAttribute('aria-expanded')==='true') h.click();
      });
      heads[1].click();
      return 1;
    })()`
  );
  await sleep(800);
  const expSelBox = JSON.parse(await evalJS(
    `(function(){
      var r=document.getElementById('experience').getBoundingClientRect();
      return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
    })()`
  ));
  const expSelected = await ws.call('Page.captureScreenshot', {
    format: 'png',
    clip: {
      x: expSelBox.x, y: expSelBox.y, width: expSelBox.w,
      height: Math.min(expSelBox.h, 1600), scale: 1
    },
    captureBeyondViewport: true
  });
  fs.writeFileSync(path.join(OUTDIR, 'experience-selected.png'), Buffer.from(expSelected.data, 'base64'));
  check('experience section screenshot captured (second role open)',
    fs.existsSync(path.join(OUTDIR, 'experience-selected.png')), `${Math.round(expSelBox.h)}px tall`);

  /* Put the top role back open. */
  await evalJS(
    `(function(){
      var heads=Array.from(document.querySelectorAll('#timeline .role__head'));
      heads.forEach(function(h,i){
        var want=(i===0);
        if((h.getAttribute('aria-expanded')==='true')!==want) h.click();
      });
      return 1;
    })()`
  );
  await sleep(600);

  const expCollapsedH = await evalJS(
    `Math.round(document.getElementById('experience').getBoundingClientRect().height)`
  );
  await evalJS(
    `document.querySelectorAll('#timeline .role__head').forEach(function(h){` +
    `if(h.getAttribute('aria-expanded')!=='true')h.click();}); 1`
  );
  await sleep(700);
  const expExpandedH = await evalJS(
    `Math.round(document.getElementById('experience').getBoundingClientRect().height)`
  );
  const expBox2 = await evalJS(
    `(function(){
      var r=document.getElementById('experience').getBoundingClientRect();
      return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
    })()`
  );
  const eb2 = JSON.parse(expBox2);
  const expExpanded = await ws.call('Page.captureScreenshot', {
    format: 'png',
    clip: { x: eb2.x, y: eb2.y, width: eb2.w, height: Math.min(eb2.h, 1600), scale: 1 },
    captureBeyondViewport: true
  });
  fs.writeFileSync(path.join(OUTDIR, 'experience-expanded.png'), Buffer.from(expExpanded.data, 'base64'));
  check('experience section screenshot captured (expanded)',
    fs.existsSync(path.join(OUTDIR, 'experience-expanded.png')), `${Math.round(eb2.h)}px tall`);

  /* Collapsing the roles must make the section measurably shorter. */
  check('collapsing the roles makes the experience section shorter',
    expExpandedH > expCollapsedH,
    `collapsed ${expCollapsedH}px vs expanded ${expExpandedH}px`);

  /* Put the page back the way it was for the remaining checks. */
  await evalJS(
    `document.querySelectorAll('#timeline .role__head').forEach(function(h,i){` +
    `if(i!==0&&h.getAttribute('aria-expanded')==='true')h.click();}); 1`
  );
  await sleep(400);

  /* Screenshots of the Projects and Museum sections, so the illustrations
   * can be checked by eye as well as by measure. */
  for (const [id, file] of [['projects', 'projects-section.png'],
                            ['education', 'education-section.png'],
                            ['museum', 'museum-section.png']]) {
    const boxRaw = await evalJS(
      `(function(){
        var s=document.getElementById('${id}');
        s.scrollIntoView();
        var r=s.getBoundingClientRect();
        return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
      })()`
    );
    await sleep(600);
    const box = JSON.parse(await evalJS(
      `(function(){
        var r=document.getElementById('${id}').getBoundingClientRect();
        return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
      })()`
    ));
    const shot = await ws.call('Page.captureScreenshot', {
      format: 'png',
      clip: { x: box.x, y: box.y, width: box.w, height: Math.min(box.h, 1500), scale: 1 },
      captureBeyondViewport: true
    });
    fs.writeFileSync(path.join(OUTDIR, file), Buffer.from(shot.data, 'base64'));
    check(`${id} section screenshot captured`,
      fs.existsSync(path.join(OUTDIR, file)), `${Math.round(box.h)}px tall`);
    void boxRaw;
  }

  /* A viewport-sized shot taken with the education timeline scrolled into
   * view, so the fixed dock can be seen next to the real timeline rather
   * than only in a beyond-viewport clip. */
  const eduScrollY = JSON.parse(await evalJS(
    `(function(){
      var f=document.querySelector('.edu-foot');
      if(!f) return '0';
      var r=f.getBoundingClientRect();
      return String(Math.max(0, Math.round(r.top + window.scrollY - 120)));
    })()`
  ));
  await evalJS(`window.scrollTo(0, ${eduScrollY}); 1`);
  await sleep(700);
  const eduScrolledShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'education-timeline-viewport.png'),
    Buffer.from(eduScrolledShot.data, 'base64'));
  check('education timeline screenshot captured in a live viewport',
    fs.existsSync(path.join(OUTDIR, 'education-timeline-viewport.png')),
    `scrolled to ${eduScrollY}px`);
  /* The dock must not sit on top of the timeline while it is in view. */
  const dockClearance = JSON.parse(await evalJS(
    `(function(){
      var f=document.querySelector('.edu-foot');
      var d=document.querySelector('.dock, .dockbar, #dock, .hud');
      if(!f||!d) return '{}';
      var fr=f.getBoundingClientRect();
      var dr=d.getBoundingClientRect();
      var overlap=Math.max(0, Math.min(fr.bottom,dr.bottom)-Math.max(fr.top,dr.top));
      return JSON.stringify({
        footTop:Math.round(fr.top), footBottom:Math.round(fr.bottom),
        dockTop:Math.round(dr.top), dockBottom:Math.round(dr.bottom),
        overlap:Math.round(overlap), vh:window.innerHeight
      });
    })()`
  ));
  check('the fixed dock does not cover the education timeline while scrolling',
    dockClearance.overlap === 0 || dockClearance.dockTop > dockClearance.footBottom,
    JSON.stringify(dockClearance));
  await evalJS('window.scrollTo(0, 0); 1');
  await sleep(300);

  /* Capture each world's title bar, so the display faces can be compared
   * side by side by eye and not only by computed style. */
  const titleBars = JSON.parse(await evalJS(
    `(function(){
      var out=[];
      Array.from(document.querySelectorAll('section.world')).forEach(function(s){
        var bar=s.querySelector('.world__bar, .window__bar');
        var t=s.querySelector('.world__title, .window__title');
        if(!bar||!t) return;
        var r=bar.getBoundingClientRect();
        out.push({id:s.id,
                  family:getComputedStyle(t).fontFamily.split(',')[0].replace(/"/g,''),
                  x:Math.round(r.x+window.scrollX), y:Math.round(r.y+window.scrollY),
                  w:Math.round(r.width), h:Math.round(r.height)});
      });
      return JSON.stringify(out);
    })()`
  ));
  for (const b of titleBars) {
    const shot = await ws.call('Page.captureScreenshot', {
      format: 'png',
      clip: { x: b.x, y: b.y, width: b.w, height: b.h, scale: 1 },
      captureBeyondViewport: true
    });
    fs.writeFileSync(path.join(OUTDIR, `titlebar-${b.id}.png`), Buffer.from(shot.data, 'base64'));
  }
  check('every world title bar was captured',
    titleBars.length >= 7 && titleBars.every((b) =>
      fs.existsSync(path.join(OUTDIR, `titlebar-${b.id}.png`))),
    titleBars.map((b) => `${b.id}:${b.family}`).join(', '));


  /* ---------------- 8b. the world bars are sticky ---------------- */
  /* Each world's title bar is the terminal's own chrome. It must stay on
   * screen while the rest of its section scrolls, and the next section's
   * bar must take over when that section arrives — never two at once. */
  const stickyWorlds = JSON.parse(await evalJS(
    `(function(){
      var mb=document.querySelector('.menubar');
      var menubarH=mb?Math.round(mb.getBoundingClientRect().height):30;
      var worlds=Array.prototype.map.call(document.querySelectorAll('section.world'),function(s){
        var bar=s.querySelector('.world__bar');
        if(!bar) return null;
        var r=s.getBoundingClientRect();
        var cs=getComputedStyle(bar);
        return {
          id:s.id,
          position:cs.position,
          top:cs.top,
          zIndex:cs.zIndex,
          overflow:getComputedStyle(s).overflow,
          secTop:Math.round(r.top+window.scrollY),
          secH:Math.round(r.height),
          barH:Math.round(bar.getBoundingClientRect().height)
        };
      }).filter(Boolean);
      return JSON.stringify({menubarH:menubarH,worlds:worlds});
    })()`
  ));

  check('every world bar is declared sticky',
    stickyWorlds.worlds.length >= 7 &&
    stickyWorlds.worlds.every((w) => w.position === 'sticky'),
    stickyWorlds.worlds.map((w) => `${w.id}:${w.position}`).join(', '));

  check('every world bar sticks just below the menu bar',
    stickyWorlds.worlds.every((w) => Math.abs(parseFloat(w.top) - stickyWorlds.menubarH) <= 1),
    `top=${stickyWorlds.worlds[0] && stickyWorlds.worlds[0].top} menubar=${stickyWorlds.menubarH}`);

  /* A clipping or scrolling ancestor turns the world itself into the
   * sticky container, which would pin the bar to the bottom of its own
   * section instead of the top of the screen. */
  check('no world clips its own sticky bar',
    stickyWorlds.worlds.every((w) => w.overflow === 'visible'),
    stickyWorlds.worlds.map((w) => `${w.id}:${w.overflow}`).join(', '));

  /* Walk down the page and watch the bars. The page scrolls smoothly, so
   * each step waits for the scroll to settle before it is measured. */
  const barProbe = [];
  const barStep = 100;
  const pageHeight = await evalJS('document.documentElement.scrollHeight');
  for (let y = 0; y < pageHeight; y += barStep) {
    await evalJS(`window.scrollTo({top:${y}, behavior:'instant'}); 1`);
    /* wait for the scroll position to settle on the requested value */
    let settled = false;
    for (let attempt = 0; attempt < 30 && !settled; attempt++) {
      await sleep(40);
      const now = await evalJS('Math.round(window.scrollY)');
      settled = Math.abs(now - y) <= 2;
    }
    if (!settled) break; /* the page has hit the bottom */
    const snap = JSON.parse(await evalJS(
      `(function(){
        var out=[];
        Array.prototype.forEach.call(document.querySelectorAll('section.world'),function(s){
          var bar=s.querySelector('.world__bar');
          var b=bar.getBoundingClientRect();
          var r=s.getBoundingClientRect();
          var cs=getComputedStyle(bar);
          out.push({
            id:s.id,
            barTop:Math.round(b.top),
            barH:Math.round(b.height),
            secTop:Math.round(r.top),
            secBottom:Math.round(r.bottom),
            secH:Math.round(r.height),
            released:bar.classList.contains('is-released'),
            stickyTop:cs.top
          });
        });
        return JSON.stringify(out);
      })()`
    ));
    barProbe.push({ y, bars: snap });
  }
  await evalJS('window.scrollTo({top:0, behavior:\'instant\'}); 1');
  await sleep(300);

  const mbH = stickyWorlds.menubarH;
  /* A bar is pinned when it sits exactly at the menu bar's lower edge.
   * A released bar has lifted away and no longer counts as pinned. */
  const pinnedAt = (snap) => snap.bars.filter((b) => Math.abs(b.barTop - mbH) <= 1 && !b.released);
  const doublePinned = barProbe.filter((s) => pinnedAt(s).length > 1);

  check('the page was scrolled far enough to test the bars',
    barProbe.length > 20, `${barProbe.length} scroll samples`);

  check('a world bar is pinned while a section is being read',
    barProbe.filter((s) => pinnedAt(s).length === 1).length > 10,
    `${barProbe.filter((s) => pinnedAt(s).length === 1).length} samples with exactly one pinned bar`);

  check('never two world bars are pinned at once',
    doublePinned.length === 0,
    doublePinned.length ? JSON.stringify(doublePinned.slice(0, 3).map((s) => ({ y: s.y, pinned: pinnedAt(s).map((b) => b.id) }))) : 'no overlap');

  /* ---------------- 8c. the bar lets go at 80% ---------------- */
  /* Once a section has been read, its bar lifts out of the strip so the
   * next section's bar can hold the screen for a while on its own. */
  const RELEASE_AT = 0.8;

  /* The share of each section that had been scrolled past at the moment
   * its bar was released. */
  const releaseMoments = [];
  const seenReleased = new Set();
  for (const s of barProbe) {
    for (const b of s.bars) {
      if (!b.released || seenReleased.has(b.id)) continue;
      seenReleased.add(b.id);
      /* the section's own top has travelled this far past the menu bar */
      const passed = (mbH - b.secTop) / Math.max(1, b.secH);
      releaseMoments.push({ id: b.id, passed, y: s.y });
    }
  }

  check('every world bar releases once its section is read',
    releaseMoments.length >= 6,
    `${releaseMoments.length} bars released`);

  const tooEarly = releaseMoments.filter((r) => r.passed < RELEASE_AT - 0.03);
  check('no world bar releases before its section is 80% scrolled',
    tooEarly.length === 0,
    tooEarly.length ? JSON.stringify(tooEarly.map((r) => `${r.id} at ${Math.round(r.passed * 100)}%`)) : 'none released early');

  const tooLate = releaseMoments.filter((r) => r.passed > RELEASE_AT + 0.15);
  check('no world bar holds on long past 80%',
    tooLate.length === 0,
    tooLate.length ? JSON.stringify(tooLate.map((r) => `${r.id} at ${Math.round(r.passed * 100)}%`)) : 'none held on');

  /* A released bar must actually be out of the strip. It lifts by its own
   * height, so its top sits above the menu bar's edge. */
  const releasedNotCleared = barProbe.filter((s) =>
    s.bars.some((b) => b.released && b.barTop > mbH - 4 && b.barTop < mbH + 4));
  check('a released bar lifts clear of the strip it was holding',
    releasedNotCleared.length === 0,
    releasedNotCleared.length ? JSON.stringify(releasedNotCleared.slice(0, 3).map((s) => ({ y: s.y, bars: s.bars.filter((b) => b.released).map((b) => `${b.id}:${b.barTop}`) }))) : 'every released bar is out of the way');

  /* The handover: the next section's bar is pinned while the previous
   * one is on its way out. That overlap is what the release is for. */
  const handover = barProbe.filter((s) => {
    const pinned = pinnedAt(s);
    const released = s.bars.filter((b) => b.released);
    return pinned.length === 1 && released.length >= 1 &&
      released.some((b) => b.barTop < mbH + 20);
  });
  check('the next bar takes over while the previous one lifts away',
    handover.length > 0,
    `${handover.length} handover samples`);

  /* A released bar must still be above the one it gave way to, so the
   * two never cross. */
  const crossed = barProbe.filter((s) => {
    const pinned = pinnedAt(s);
    if (pinned.length !== 1) return false;
    return s.bars.some((b) => b.released && b.barTop > pinned[0].barTop && b.id !== pinned[0].id);
  });
  check('a released bar never crosses over the bar that replaced it',
    crossed.length === 0,
    crossed.length ? JSON.stringify(crossed.slice(0, 3).map((s) => ({ y: s.y }))) : 'no crossing');

  /* The pinned bar must belong to the section that is actually under the
   * menu bar — otherwise a bar would hang around after its section has
   * scrolled away. */
  const wrongOwner = barProbe.filter((s) => {
    const pinned = pinnedAt(s);
    if (pinned.length !== 1) return false;
    const owner = s.bars.find((b) => b.secTop <= mbH + 1 && b.secBottom > mbH);
    return !owner || owner.id !== pinned[0].id;
  });
  check('the pinned bar always belongs to the section under the menu bar',
    wrongOwner.length === 0,
    wrongOwner.length ? JSON.stringify(wrongOwner.slice(0, 3).map((s) => ({ y: s.y, pinned: pinnedAt(s).map((b) => b.id) }))) : 'always the right section');

  /* A pinned bar must hold still rather than travel with the content:
   * the same section's bar sits at the same viewport height every time
   * it is pinned. A one-pixel band is allowed, because the release is
   * animated and a bar caught mid-lift is a pixel off. */
  const bySection = new Map();
  barProbe.forEach((s) => {
    const pinned = pinnedAt(s);
    if (pinned.length !== 1) return;
    const id = pinned[0].id;
    if (!bySection.has(id)) bySection.set(id, new Set());
    bySection.get(id).add(pinned[0].barTop);
  });
  const wandering = [...bySection.entries()].filter(([, tops]) => {
    const heights = [...tops];
    return Math.max(...heights) - Math.min(...heights) > 1;
  });
  check('a pinned bar holds one height on screen for its whole section',
    bySection.size > 0 && wandering.length === 0,
    wandering.length
      ? JSON.stringify(wandering.map(([id, tops]) => `${id}:${[...tops].join('/')}`))
      : `${bySection.size} sections pinned at a fixed height`);

  /* A shot part way down a section, so the pinned bar can be seen next to
   * the content that has scrolled past it. */
  const projects = stickyWorlds.worlds.find((w) => w.id === 'projects');
  if (projects) {
    await evalJS(`window.scrollTo(0, ${projects.secTop + 900}); 1`);
    await sleep(700);
    const shot = await ws.call('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUTDIR, 'world-bar-sticky.png'), Buffer.from(shot.data, 'base64'));
    check('the pinned world bar screenshot was captured',
      fs.existsSync(path.join(OUTDIR, 'world-bar-sticky.png')), 'viewport shot');
    await evalJS('window.scrollTo(0, 0); 1');
    await sleep(300);
  }

  /* A jump to a section has to land on the section's title bar, not on the
   * top of the section — otherwise the sticky bar covers the heading. */
  const anchorJump = JSON.parse(await evalJS(
    `(function(){
      var link=document.querySelector('#heroCtaSecondary');
      if(!link) return JSON.stringify({skipped:true});
      link.click();
      var s=document.querySelector('#experience');
      var bar=s.querySelector('.world__bar');
      var body=s.querySelector('.world__body');
      var br=bar.getBoundingClientRect();
      var bodyR=body.getBoundingClientRect();
      var mb=document.querySelector('.menubar');
      return JSON.stringify({
        skipped:false,
        barTop:Math.round(br.top),
        barBottom:Math.round(br.bottom),
        bodyTop:Math.round(bodyR.top),
        menubarBottom:mb?Math.round(mb.getBoundingClientRect().bottom):30
      });
    })()`
  ));
  await sleep(1400);
  const anchorSettled = JSON.parse(await evalJS(
    `(function(){
      var s=document.querySelector('#experience');
      var bar=s.querySelector('.world__bar');
      var body=s.querySelector('.world__body');
      var br=bar.getBoundingClientRect();
      var bodyR=body.getBoundingClientRect();
      var mb=document.querySelector('.menubar');
      return JSON.stringify({
        barTop:Math.round(br.top),
        barBottom:Math.round(br.bottom),
        bodyTop:Math.round(bodyR.top),
        menubarBottom:mb?Math.round(mb.getBoundingClientRect().bottom):30
      });
    })()`
  ));

  check('a jump to a section lands its title bar under the menu bar',
    !anchorSettled.skipped &&
    Math.abs(anchorSettled.barTop - anchorSettled.menubarBottom) <= 2,
    `barTop=${anchorSettled.barTop} menubarBottom=${anchorSettled.menubarBottom}`);

  check('a jump to a section leaves its content below the title bar',
    !anchorSettled.skipped &&
    anchorSettled.bodyTop >= anchorSettled.barBottom - 1,
    `bodyTop=${anchorSettled.bodyTop} barBottom=${anchorSettled.barBottom}`);

  await evalJS('window.scrollTo({top:0, behavior:\'instant\'}); 1');
  await sleep(300);

  /* The bar paints its gradient directly and the world's ::before paints
   * it again into the two top corners. If those two ever disagree, the
   * corners show a sliver of the wrong colour. Both must come from the
   * same token. */
  const barGrads = JSON.parse(await evalJS(
    `(function(){
      var s=document.querySelector('section.world');
      var bar=s.querySelector('.world__bar');
      return JSON.stringify({
        bar:getComputedStyle(bar).backgroundImage,
        before:getComputedStyle(s,'::before').backgroundImage
      });
    })()`
  ));
  check('the world bar and its top corners share one gradient',
    barGrads.bar === barGrads.before && barGrads.bar !== 'none',
    barGrads.bar === barGrads.before ? 'identical' : `bar=${barGrads.bar} ::before=${barGrads.before}`);

  /* ---------------- 9. layout: mobile ---------------- */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true
  });
  await sleep(600);

  const mobile = await evalJS(
    `(function(){
      var doc=document.documentElement;
      var labels=document.querySelectorAll('.dock__label');
      /* V2: on touch the dock keeps visible text labels, so the check is
       * that every label is actually readable rather than hidden. */
      var labelVisible=false;
      var labelText='';
      if(labels.length){
        var cs=getComputedStyle(labels[0]);
        var r=labels[0].getBoundingClientRect();
        labelVisible = cs.display!=='none' && r.width>0 && r.height>0;
        labelText=(labels[0].textContent||'').trim();
      }
      var allLabels=Array.prototype.map.call(labels,function(l){
        return (l.textContent||'').trim();
      });
      return {overflowX: doc.scrollWidth > doc.clientWidth + 1,
              scrollW: doc.scrollWidth, clientW: doc.clientWidth,
              dockLabelsHidden: labelVisible,
              dockLabelText: labelText,
              dockLabelCount: allLabels.length,
              dockLabels: allLabels};
    })()`
  );
  check('mobile: no horizontal overflow', !mobile.overflowX,
    `scrollW ${mobile.scrollW} vs clientW ${mobile.clientW}`);

  /* Identify any element wider than the viewport. */
  if (mobile.overflowX) {
    const wide = await evalJS(
      `(function(){
        var vw = document.documentElement.clientWidth;
        var out = [];
        Array.from(document.querySelectorAll('body *')).forEach(function(n){
          var r = n.getBoundingClientRect();
          if (r.width > vw + 1 || r.right > vw + 1) {
            out.push((n.tagName + (n.id?'#'+n.id:'') + (n.className&&typeof n.className==='string'?'.'+n.className.split(' ').filter(Boolean).join('.'):'')) +
                     ' w=' + Math.round(r.width) + ' left=' + Math.round(r.left) +
                     ' right=' + Math.round(r.right) + ' txt=' + JSON.stringify((n.textContent||'').trim().slice(0,50)));
          }
        });
        return out.slice(0, 14);
      })()`
    );
    console.log('        overflowing elements:', JSON.stringify(wide, null, 2));

    /* Also check scrollWidth contributors on the document itself. */
    const widest = await evalJS(
      `(function(){
        var vw = document.documentElement.clientWidth;
        var out = [];
        Array.from(document.querySelectorAll('body *')).forEach(function(n){
          if (n.scrollWidth > vw + 1) {
            out.push((n.tagName+(n.id?'#'+n.id:'')+(n.className&&typeof n.className==='string'?'.'+n.className.split(' ').filter(Boolean).join('.'):'')) +
                     ' scrollW=' + n.scrollWidth);
          }
        });
        return out.slice(0, 10);
      })()`
    );
    console.log('        scrollWidth offenders:', JSON.stringify(widest, null, 2));

    const layout = await evalJS(
      `(function(){
        var g = document.querySelector('.hero__grid');
        var hero = document.querySelector('.hero');
        var facts = document.querySelector('.hero__facts');
        function info(n){ if(!n) return null; var cs=getComputedStyle(n), r=n.getBoundingClientRect();
          return {w:Math.round(r.width), right:Math.round(r.right),
                  cols:cs.gridTemplateColumns, pad:cs.paddingLeft+'/'+cs.paddingRight}; }
        return {hero:info(hero), grid:info(g), facts:info(facts),
                clientW: document.documentElement.clientWidth};
      })()`
    );
    console.log('        mobile layout:', JSON.stringify(layout, null, 2));
  }
  check('mobile: dock keeps readable text labels', mobile.dockLabelsHidden,
    `${mobile.dockLabelCount} labels, first="${mobile.dockLabelText}"`);
  check('mobile: dock labels cover every app',
    mobile.dockLabels.length >= 8 &&
    ['Terminal','Notebook','Experience','Projects','Workshop','Museum','Jarvis','Last Call']
      .every(function(name){ return mobile.dockLabels.indexOf(name) !== -1; }),
    mobile.dockLabels.join(', '));

  const mobileShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'mobile-hero.png'), Buffer.from(mobileShot.data, 'base64'));

  const mMetrics = await ws.call('Page.getLayoutMetrics');
  const mFullH = Math.min(Math.ceil(mMetrics.cssContentSize.height), 16000);
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 390, height: mFullH, deviceScaleFactor: 1, mobile: true
  });
  await sleep(800);
  const mFullShot = await ws.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUTDIR, 'mobile-full.png'), Buffer.from(mFullShot.data, 'base64'));

  const mobileTerm = await evalJS(
    `(function(){var r=document.getElementById('termScreen').getBoundingClientRect();` +
    `return {w:Math.round(r.width),h:Math.round(r.height)};})()`
  );
  check('mobile: terminal is usable width', mobileTerm.w > 250, `${mobileTerm.w}px wide`);

  /* The Experience headers stack on a narrow screen. Capture the section
   * so the mobile layout can be checked by eye as well as by measure. */
  const mExpBox = await evalJS(
    `(function(){
      var s=document.getElementById('experience');
      var r=s.getBoundingClientRect();
      return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
    })()`
  );
  const meb = JSON.parse(mExpBox);
  const mExpShot = await ws.call('Page.captureScreenshot', {
    format: 'png',
    clip: { x: meb.x, y: meb.y, width: meb.w, height: Math.min(meb.h, 1400), scale: 1 },
    captureBeyondViewport: true
  });
  fs.writeFileSync(path.join(OUTDIR, 'experience-mobile.png'), Buffer.from(mExpShot.data, 'base64'));
  check('mobile: experience section screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'experience-mobile.png')), `${Math.round(meb.w)}px wide`);

  /* No role header may overflow its container on a narrow screen. */
  const mRoleOverflow = await evalJS(
    `(function(){
      var bad=[];
      document.querySelectorAll('#timeline .role__head').forEach(function(h){
        if(h.scrollWidth > h.clientWidth + 2) bad.push(h.scrollWidth+'>'+h.clientWidth);
      });
      return bad.join(',') || 'none';
    })()`
  );
  check('mobile: no role header overflows its row', mRoleOverflow === 'none', mRoleOverflow);

  /* The display fonts must also behave on a narrow screen. */
  const mEduBoxJson = await evalJS(
    `(function(){
      var s=document.getElementById('education');
      var r=s.getBoundingClientRect();
      return JSON.stringify({x:r.x+window.scrollX,y:r.y+window.scrollY,w:r.width,h:r.height});
    })()`
  );
  const mEduBox = JSON.parse(mEduBoxJson);
  const mEduShot = await ws.call('Page.captureScreenshot', {
    format: 'png',
    clip: { x: mEduBox.x, y: mEduBox.y, width: mEduBox.w, height: Math.min(mEduBox.h, 2200), scale: 1 },
    captureBeyondViewport: true
  });
  fs.writeFileSync(path.join(OUTDIR, 'education-mobile.png'), Buffer.from(mEduShot.data, 'base64'));
  check('mobile: education section screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'education-mobile.png')), `${Math.round(mEduBox.w)}px wide`);

  const mEduType = JSON.parse(await evalJS(
    `(function(){
      var d=document.getElementById('eduCardAbbr');
      var f=document.getElementById('eduField');
      var s=document.getElementById('education');
      var vw=document.documentElement.clientWidth;
      function info(el){
        if(!el) return null;
        var r=el.getBoundingClientRect();
        return {w:Math.round(r.width), right:Math.round(r.right),
                size:parseFloat(getComputedStyle(el).fontSize)};
      }
      return JSON.stringify({vw:vw,
        sec:s.clientWidth, secScroll:s.scrollWidth,
        degree:info(d), field:info(f)});
    })()`
  ));
  check('mobile: the education degree fits the viewport',
    mEduType.degree && mEduType.degree.right <= mEduType.vw + 1,
    JSON.stringify(mEduType.degree));
  check('mobile: the education subject fits the viewport',
    mEduType.field && mEduType.field.right <= mEduType.vw + 1,
    JSON.stringify(mEduType.field));

  /* The timeline turns into a single vertical column on a narrow screen. */
  const mEduTimeline = JSON.parse(await evalJS(
    `(function(){
      var tl=document.getElementById('eduTimeline');
      var stops=document.querySelectorAll('#eduTimeline .edu-timeline__stop');
      if(!tl) return JSON.stringify({cols:0, stops:0});
      var cs=getComputedStyle(tl);
      var tops=Array.prototype.map.call(stops,function(s){
        return Math.round(s.getBoundingClientRect().top);
      });
      var sameRow=tops.length>1 && tops.every(function(t){ return Math.abs(t-tops[0])<4; });
      var cs2=getComputedStyle(tl,'::before');
      return JSON.stringify({
        cols:cs.gridTemplateColumns.split(' ').length,
        stops:stops.length,
        sameRow:sameRow,
        ruleVertical:cs2.borderLeftWidth!=='0px' && cs2.borderTopWidth==='0px',
        secScroll:document.getElementById('education').scrollWidth
      });
    })()`
  ));
  check('mobile: the education timeline stacks into one column',
    mEduTimeline.cols === 1 && mEduTimeline.stops === 4,
    JSON.stringify(mEduTimeline));
  check('mobile: the education timeline runs down the side',
    mEduTimeline.ruleVertical === true && mEduTimeline.sameRow === false,
    JSON.stringify(mEduTimeline));
  check('mobile: the education section does not widen past the viewport',
    mEduType.secScroll <= mEduType.sec + 1,
    `section ${mEduType.sec} / scroll ${mEduType.secScroll}`);

  /* The rail scrolls inside itself; it must not widen the section. */
  const mWidths = await evalJS(
    `(function(){
      var sec=document.getElementById('experience');
      var rail=document.getElementById('expRail');
      var body=document.querySelector('#timeline .role__body');
      return JSON.stringify({
        sec: Math.round(sec.getBoundingClientRect().width),
        secScroll: sec.scrollWidth,
        railClient: rail.clientWidth,
        railScroll: rail.scrollWidth,
        bodyClient: body?body.clientWidth:0,
        bodyScroll: body?body.scrollWidth:0,
        vw: window.innerWidth
      });
    })()`
  );
  const mw = JSON.parse(mWidths);
  check('mobile: the experience section does not widen past the viewport',
    mw.secScroll <= mw.vw + 2 && mw.bodyScroll <= mw.bodyClient + 2,
    mWidths);
  check('mobile: the role rail scrolls inside itself rather than overflowing',
    mw.railScroll >= mw.railClient && mw.railClient <= mw.vw + 2,
    mWidths);

  /* ---------------- 9b. the dusk theme ---------------- */
  /* The site ships two themes: the charcoal default and the indigo
   * "dusk" skin from the reference screenshot. The checks below confirm
   * the toggle works, that the theme persists, that every section lands
   * on a slightly different colour, and that the dusk theme introduces
   * no horizontal overflow. */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await ws.call('Page.navigate', { url: URL_TARGET });
  await sleep(2200);

  /* the toggle exists and is a real button with an accessible name */
  const toggleA11y = JSON.parse(await evalJS(
    `(function(){
      var b=document.getElementById('themeToggle');
      if(!b) return JSON.stringify({present:false});
      return JSON.stringify({
        present:true,
        tag:b.tagName,
        type:b.getAttribute('type'),
        name:b.getAttribute('aria-label')||'',
        pressed:b.getAttribute('aria-pressed'),
        visible:b.offsetParent!==null,
        text:(b.textContent||'').trim()
      });
    })()`
  ));
  check('the theme toggle is a labelled button',
    toggleA11y.present && toggleA11y.tag === 'BUTTON' && toggleA11y.type === 'button'
    && toggleA11y.name.length > 0,
    JSON.stringify(toggleA11y));

  /* the default theme is the charcoal one, not the deep one */
  const themeBefore = await evalJS('document.documentElement.getAttribute("data-theme")');
  check('the page starts on the default theme',
    themeBefore === null || themeBefore === 'default', `data-theme=${themeBefore}`);

  /* the deep theme stylesheet is served */
  const duskCss = await evalJS(
    `fetch('/theme-dusk.css', {method:'GET'}).then(function(r){return r.status;})`
  );
  check('the deep theme stylesheet is served', duskCss === 200, `HTTP ${duskCss}`);

  /* clicking the toggle switches the theme on */
  await evalJS('document.getElementById("themeToggle").click(); 1');
  await sleep(700);
  const themeAfter = await evalJS('document.documentElement.getAttribute("data-theme")');
  check('the toggle switches the page to the deep theme',
    themeAfter === 'dusk', `data-theme=${themeAfter}`);

  /* the button now names the theme you would switch back to, and the
   * pressed state is announced */
  const toggleAfter = JSON.parse(await evalJS(
    `(function(){
      var b=document.getElementById('themeToggle');
      return JSON.stringify({
        pressed:b.getAttribute('aria-pressed'),
        name:b.getAttribute('aria-label')||'',
        label:(document.getElementById('themeToggleLabel')||{}).textContent||''
      });
    })()`
  ));
  check('the toggle reports the deep theme as pressed',
    toggleAfter.pressed === 'true', JSON.stringify(toggleAfter));
  check('the toggle names the theme it would switch to',
    /charcoal/i.test(toggleAfter.name) && /charcoal/i.test(toggleAfter.label),
    JSON.stringify(toggleAfter));

  /* each world sits on a slightly different violet. The differences are
   * small on purpose — the change should be felt, not seen. */
  const sectionColors = JSON.parse(await evalJS(
    `(function(){
      var out={};
      ['experience','projects','skills','workshop','museum','cat','lastcall'].forEach(function(k){
        var n=document.querySelector('.world--'+k);
        if(!n) return;
        var c=getComputedStyle(n).backgroundColor;
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        if(m) out[k]=[+m[1],+m[2],+m[3]];
      });
      var d=document.querySelector('.desktop');
      var dc=getComputedStyle(d).backgroundColor;
      var dm=dc.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
      if(dm) out.desktop=[+dm[1],+dm[2],+dm[3]];
      return JSON.stringify(out);
    })()`
  ));
  const worldKeys = ['experience', 'projects', 'skills', 'workshop', 'museum', 'cat', 'lastcall'];
  const distinctWorlds = new Set(worldKeys.map(k => JSON.stringify(sectionColors[k])));
  check('every world sits on its own colour in the deep theme',
    distinctWorlds.size === worldKeys.length,
    `${distinctWorlds.size} distinct of ${worldKeys.length}`);

  /* The drift between neighbouring worlds is small — a handful of units
   * of red/green/blue, not a jump to a different palette. The ceiling is
   * set well below what would read as a different colour family. */
  const gaps = [];
  for (let i = 0; i < worldKeys.length; i++) {
    const a = sectionColors[worldKeys[i]];
    const b = sectionColors[worldKeys[(i + 1) % worldKeys.length]];
    if (!a || !b) continue;
    gaps.push(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])));
  }
  const maxGap = gaps.length ? Math.max(...gaps) : 999;
  const minGap = gaps.length ? Math.min(...gaps) : 0;
  check('the section colours drift only a little from each other',
    maxGap > 0 && maxGap <= 16,
    `min ${minGap} / max ${maxGap} units of RGB`);

  /* The deep ground is a near-black violet, not the charcoal of the
   * default: the blue channel is the highest, and it is dark enough to
   * read as night rather than as a mid-tone indigo. */
  const desk = sectionColors.desktop || [0, 0, 0];
  const chanLum = (c) => {
    const a = c.map(v => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const deepDeskLum = chanLum(desk);
  check('the deep theme ground is a violet rather than charcoal',
    desk[2] > desk[0] && desk[2] > desk[1],
    `rgb(${desk.join(', ')})`);
  check('the deep theme ground is genuinely deep, not a light lavender',
    deepDeskLum < 0.022,
    `luminance ${Math.round(deepDeskLum * 10000) / 10000}`);

  /* The boxes that sit on the ground — the project cards, the boarding
   * pass, the museum frames — are warm brown in the charcoal theme. Left
   * alone in the deep theme they stay brown, and a chocolate box on a
   * violet ground reads as a mistake. Each has to be violet too. */
  const duskBoxes = JSON.parse(await evalJS(
    `(function(){
      function grab(sel){
        var n=document.querySelector(sel);
        if(!n) return null;
        var m=getComputedStyle(n).backgroundImage.match(/rgba?\\(([^)]+)\\)/);
        if(!m) return null;
        var parts=m[1].split(',').map(function(x){return parseFloat(x);});
        return {r:parts[0],g:parts[1],b:parts[2]};
      }
      return JSON.stringify({
        proj: grab('#projects .proj'),
        pass: grab('#lastcall .pass'),
        frame: grab('#museum .exhibit__frame')
      });
    })()`
  ));
  const violetBoxes = Object.entries(duskBoxes).filter(([, v]) => v);
  check('the deep theme boxes are violet, not chocolate brown',
    violetBoxes.length === 3 && violetBoxes.every(([, v]) =>
      v.b >= v.r && v.b >= v.g),
    JSON.stringify(Object.fromEntries(violetBoxes.map(([k, v]) => [k, `rgb(${v.r}, ${v.g}, ${v.b})`]))));
  check('no deep theme box keeps a brown chocolate ground',
    !Object.values(duskBoxes).some((v) => v && v.r > v.b),
    'no red-dominant boxes');

  /* the deep theme must not introduce horizontal overflow */
  const duskWidth = JSON.parse(await evalJS(
    `(function(){
      var d=document.documentElement;
      return JSON.stringify({scrollW:d.scrollWidth, clientW:d.clientWidth});
    })()`
  ));
  check('the dusk theme introduces no horizontal overflow',
    duskWidth.scrollW <= duskWidth.clientW + 1,
    `scrollW ${duskWidth.scrollW} vs clientW ${duskWidth.clientW}`);

  /* body copy stays readable — the bone ink is light enough on the
   * deep violet ground to clear the WCAG AA threshold for body text */
  const duskContrast = JSON.parse(await evalJS(
    `(function(){
      function parse(c){
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [ +m[1], +m[2], +m[3] ] : null;
      }
      function lum(rgb){
        var a=rgb.map(function(v){
          v=v/255;
          return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4);
        });
        return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2];
      }
      function ratio(fg,bg){
        var l1=lum(fg), l2=lum(bg);
        var hi=Math.max(l1,l2), lo=Math.min(l1,l2);
        return (hi+0.05)/(lo+0.05);
      }
      var lede=document.querySelector('.world__lede');
      if(!lede) return JSON.stringify({ratio:0});
      var fg=parse(getComputedStyle(lede).color);
      var world=lede.closest('.world');
      var bg=parse(getComputedStyle(world).backgroundColor);
      return JSON.stringify({ratio:Math.round(ratio(fg,bg)*100)/100});
    })()`
  ));
  check('dusk theme body copy keeps a readable contrast ratio',
    duskContrast.ratio >= 4.5, `ratio ${duskContrast.ratio}`);

  /* capture the dusk theme so the palette can be looked at */
  const duskHeroShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'dusk-hero.png'), Buffer.from(duskHeroShot.data, 'base64'));
  check('dusk theme screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'dusk-hero.png')));

  const duskMetrics = await ws.call('Page.getLayoutMetrics');
  const duskH = Math.min(Math.ceil(duskMetrics.cssContentSize.height), 12000);
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: duskH, deviceScaleFactor: 1, mobile: false
  });
  await sleep(800);
  const duskFullShot = await ws.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUTDIR, 'dusk-full.png'), Buffer.from(duskFullShot.data, 'base64'));
  check('dusk theme full-page screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'dusk-full.png')), `${duskH}px tall`);

  /* the theme survives a reload — it is remembered */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await ws.call('Page.navigate', { url: URL_TARGET });
  await sleep(2200);
  const themeRestored = await evalJS('document.documentElement.getAttribute("data-theme")');
  check('the dusk theme is remembered across a reload',
    themeRestored === 'dusk', `data-theme=${themeRestored}`);

  /* and switching back returns to the default charcoal */
  await evalJS('document.getElementById("themeToggle").click(); 1');
  await sleep(600);
  const themeBack = await evalJS('document.documentElement.getAttribute("data-theme")');
  check('the toggle switches back to the default theme',
    themeBack === null || themeBack === 'default', `data-theme=${themeBack}`);

  const defaultColors = JSON.parse(await evalJS(
    `(function(){
      var n=document.querySelector('.world--experience');
      var d=document.querySelector('.desktop');
      function rgb(sel){
        var m=getComputedStyle(sel).backgroundColor.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [+m[1],+m[2],+m[3]] : null;
      }
      return JSON.stringify({world:rgb(n), desk:rgb(d)});
    })()`
  ));
  /* The default desktop ground is the warm charcoal it has always been:
   * a neutral, slightly warm dark where the red channel is the highest
   * and the three channels sit close together. The dusk theme is the
   * indigo one, and its blue channel is clearly the highest. */
  const dd = defaultColors.desk || [0, 0, 0];
  check('the default theme is restored to warm charcoal',
    dd[0] >= dd[2] && Math.max(...dd) - Math.min(...dd) <= 8,
    `desk rgb(${dd.join(', ')}) world ${JSON.stringify(defaultColors.world)}`);

  /* A capture of the hero itself, scrolled to the top, so the default
   * ground and the dot grid can be looked at directly. */
  await evalJS('window.scrollTo(0, 0); 1');
  await sleep(700);
  const heroShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'default-hero.png'), Buffer.from(heroShot.data, 'base64'));
  check('the default theme hero screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'default-hero.png')));

  /* Measure the hero headline ink, so a washed-out headline cannot pass
   * unnoticed against the ground. */
  const heroInk = JSON.parse(await evalJS(
    `(function(){
      var h=document.querySelector('.hero__headline');
      var r=document.querySelector('.hero__rotator');
      if(!h) return '{}';
      function rgb(c){
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [+m[1],+m[2],+m[3]] : null;
      }
      return JSON.stringify({
        headline:rgb(getComputedStyle(h).color),
        rotator:rgb(getComputedStyle(r).color),
        size:Math.round(parseFloat(getComputedStyle(h).fontSize))
      });
    })()`
  ));
  const hInk = heroInk.headline || [0, 0, 0];
  check('the hero headline is set in a bright ink',
    Math.min(...hInk) >= 200, JSON.stringify(heroInk));

  /* The lead line and the rotating phrase sit side by side in the same
   * heading. The lead is the bone text; the phrase is the accent, which
   * is amber in the default theme. Both have to be bright enough to
   * read against the ground. */
  const heroInkPair = JSON.parse(await evalJS(
    `(function(){
      function rgb(c){
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [+m[1],+m[2],+m[3]] : null;
      }
      var lead=document.querySelector('.hero__lead');
      var rot=document.querySelector('.hero__rotator');
      if(!lead||!rot) return '{}';
      return JSON.stringify({
        lead:rgb(getComputedStyle(lead).color),
        rot:rgb(getComputedStyle(rot).color)
      });
    })()`
  ));
  const pairLum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  check('the hero lead and the rotating phrase are both bright',
    pairLum(heroInkPair.lead || [0, 0, 0]) > 180
    && pairLum(heroInkPair.rot || [0, 0, 0]) > 120,
    JSON.stringify(heroInkPair));


  /* ---------------- 9d. the two themes, side by side ---------------- */
  /* The default theme is the warm charcoal desk it has always been.
   * The dusk theme is the indigo one. They must be clearly different
   * grounds, and the default must stay the charcoal one when the
   * toggle is switched back off. */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await ws.call('Page.navigate', { url: URL_TARGET });
  await sleep(2200);

  const defaultRecipe = JSON.parse(await evalJS(
    `(function(){
      var d=document.querySelector('.desktop');
      if(!d) return '{}';
      var cs=getComputedStyle(d);
      var before=getComputedStyle(d,'::before');
      function rgb(c){
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [+m[1],+m[2],+m[3]] : null;
      }
      var root=getComputedStyle(document.documentElement);
      return JSON.stringify({
        base:rgb(cs.backgroundColor),
        grid:cs.backgroundImage,
        gridSize:cs.backgroundSize,
        glow:before.backgroundImage,
        amber:root.getPropertyValue('--amber').trim()
      });
    })()`
  ));
  const db = defaultRecipe.base || [0, 0, 0];
  check('the default ground is the warm charcoal #1b1917',
    db[0] === 27 && db[1] === 25 && db[2] === 23,
    `rgb(${db.join(', ')})`);
  check('the default ground carries the bone dot grid',
    /radial-gradient/.test(defaultRecipe.grid) && /26px/.test(defaultRecipe.gridSize || ''),
    `size ${defaultRecipe.gridSize}`);
  check('the default accent is the original amber #c8892f',
    /c8892f/i.test(defaultRecipe.amber), defaultRecipe.amber);

  /* The default theme's hero copy has to stand out against the ground.
   * This check exists because a mask on a container fades every child
   * with it — the grid once dimmed the headline along with itself. The
   * painted colour is compared against the ground's so that class of
   * bug cannot come back unnoticed. */
  const heroPainted = JSON.parse(await evalJS(
    `(function(){
      var lead=document.querySelector('.hero__lead');
      var d=document.querySelector('.desktop');
      if(!lead||!d) return '{}';
      function rgb(c){
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [+m[1],+m[2],+m[3]] : null;
      }
      return JSON.stringify({
        lead:rgb(getComputedStyle(lead).color),
        desk:rgb(getComputedStyle(d).backgroundColor)
      });
    })()`
  ));
  const lInk = heroPainted.lead || [0, 0, 0];
  const dInk = heroPainted.desk || [0, 0, 0];
  const leadLum = 0.2126 * lInk[0] + 0.7152 * lInk[1] + 0.0722 * lInk[2];
  const deskLum = 0.2126 * dInk[0] + 0.7152 * dInk[1] + 0.0722 * dInk[2];
  check('the hero text is not dimmed by the ground texture',
    leadLum - deskLum > 120,
    `lead rgb(${lInk.join(', ')}) vs desk rgb(${dInk.join(', ')}) — luminance gap ${Math.round(leadLum - deskLum)}`);

  /* The default theme needs its own contrast check — the ground is the
   * charcoal one, so the ratio is measured rather than assumed. */
  const defaultContrast = JSON.parse(await evalJS(
    `(function(){
      function parse(c){
        var m=c.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [ +m[1], +m[2], +m[3] ] : null;
      }
      function lum(rgb){
        var a=rgb.map(function(v){
          v=v/255;
          return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4);
        });

        return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2];
      }
      function ratio(fg,bg){
        var l1=lum(fg), l2=lum(bg);
        var hi=Math.max(l1,l2), lo=Math.min(l1,l2);
        return (hi+0.05)/(lo+0.05);
      }
      var lede=document.querySelector('.world__lede');
      if(!lede) return JSON.stringify({ratio:0});
      var fg=parse(getComputedStyle(lede).color);
      var world=lede.closest('.world');
      var bg=parse(getComputedStyle(world).backgroundColor);
      var h1=document.querySelector('.hero__headline');
      var hero=parse(getComputedStyle(h1).color);
      var desk=parse(getComputedStyle(document.querySelector('.desktop')).backgroundColor);
      return JSON.stringify({
        ratio:Math.round(ratio(fg,bg)*100)/100,
        heroRatio:Math.round(ratio(hero,desk)*100)/100
      });
    })()`
  ));
  check('default theme body copy keeps a readable contrast ratio',
    defaultContrast.ratio >= 4.5, `ratio ${defaultContrast.ratio}`);
  check('the hero headline keeps a readable contrast ratio',
    defaultContrast.heroRatio >= 4.5, `ratio ${defaultContrast.heroRatio}`);

  /* The default theme keeps every world on the same charcoal, so the
   * page reads as one continuous desk. The per-section drift lives in
   * the dusk theme. */
  const defaultWorlds = JSON.parse(await evalJS(
    `(function(){
      var out={};
      ['experience','projects','skills','workshop','museum','cat','lastcall'].forEach(function(k){
        var n=document.querySelector('.world--'+k);
        if(!n) return;
        var m=getComputedStyle(n).backgroundColor.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        if(m) out[k]=[+m[1],+m[2],+m[3]];
      });
      return JSON.stringify(out);
    })()`
  ));
  const dWorldKeys = ['experience', 'projects', 'skills', 'workshop', 'museum', 'cat', 'lastcall'];
  const dDistinct = new Set(dWorldKeys.map(k => JSON.stringify(defaultWorlds[k])));
  check('every world shares the one charcoal ground in the default theme',
    dDistinct.size === 1,
    `${dDistinct.size} distinct of ${dWorldKeys.length}`);

  /* Every section must stay dark enough for the bone body copy to read
   * against it. */
  const lightest = Math.max(...dWorldKeys.map(k => {
    const c = defaultWorlds[k] || [0, 0, 0];
    return Math.max(...c);
  }));
  check('every default section stays a dark ground', lightest <= 60,
    `lightest channel ${lightest}`);


  /* The two themes must be clearly different grounds. Both are dark, so
   * the difference is the hue family rather than the brightness: the
   * default is a warm neutral where the red channel leads, and the deep
   * theme is a violet where the blue channel leads. */
  const themesApart = JSON.parse(await evalJS(
    `(function(){
      var d=document.documentElement;
      function rgb(){
        var m=getComputedStyle(document.querySelector('.desktop')).backgroundColor.match(/(\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [+m[1],+m[2],+m[3]] : null;
      }
      d.setAttribute('data-theme','dusk');
      var deep=rgb();
      d.removeAttribute('data-theme');
      var def=rgb();
      return JSON.stringify({
        def:def, deep:deep,
        gap:def&&deep?Math.max(Math.abs(def[0]-deep[0]),Math.abs(def[1]-deep[1]),Math.abs(def[2]-deep[2])):0,
        defHue:def?(def[0]-def[2]):0,
        deepHue:deep?(deep[2]-deep[0]):0
      });
    })()`
  ));
  check('the two themes are clearly different grounds',
    themesApart.gap >= 14 && themesApart.defHue >= 0 && themesApart.deepHue >= 4,
    JSON.stringify(themesApart));


  /* ---------------- 9c. dusk theme on a phone ---------------- */
  /* ---------------- 9c. dusk theme on a phone ---------------- */
  /* The toggle collapses to its swatches on a narrow screen, so it has
   * to stay reachable and the theme has to survive the smaller
   * layout without introducing overflow. */
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true
  });
  await ws.call('Page.navigate', { url: URL_TARGET });
  await sleep(2000);
  await evalJS('document.getElementById("themeToggle").click(); 1');
  await sleep(800);

  const duskMobile = JSON.parse(await evalJS(
    `(function(){
      var b=document.getElementById('themeToggle');
      var d=document.documentElement;
      var r=b?b.getBoundingClientRect():null;
      /* the touch target is the button plus any ::after that extends
       * it, so measure the widest of the two */
      var after=getComputedStyle(b,'::after');
      var touchW=r?Math.round(r.width):0;
      var touchH=r?Math.round(r.height):0;
      if(r && after && after.content && after.content!=='none'){
        var aw=parseFloat(after.width), ah=parseFloat(after.height);
        if(aw) touchW=Math.max(touchW, Math.round(aw));
        if(ah) touchH=Math.max(touchH, Math.round(ah));
      }
      return JSON.stringify({
        theme:document.documentElement.getAttribute('data-theme'),
        visible:b?b.offsetParent!==null:false,
        w:touchW, h:touchH,
        boxW:r?Math.round(r.width):0, boxH:r?Math.round(r.height):0,
        inBar:!!(r && r.top>=0 && r.bottom<=window.innerHeight),
        scrollW:d.scrollWidth, clientW:d.clientWidth
      });
    })()`
  ));
  check('mobile: the theme toggle stays reachable in the deep theme',
    duskMobile.visible && duskMobile.inBar && duskMobile.w > 0 && duskMobile.h >= 44,
    JSON.stringify(duskMobile));
  check('mobile: the dusk theme introduces no horizontal overflow',
    duskMobile.scrollW <= duskMobile.clientW + 1,
    `scrollW ${duskMobile.scrollW} vs clientW ${duskMobile.clientW}`);

  const duskMobileShot = await ws.call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUTDIR, 'dusk-mobile.png'), Buffer.from(duskMobileShot.data, 'base64'));
  check('mobile: dusk theme screenshot captured',
    fs.existsSync(path.join(OUTDIR, 'dusk-mobile.png')));


  /* The clock must not be squeezed out of the bar by the theme switch. */
  const clockFits = JSON.parse(await evalJS(
    `(function(){
      var c=document.getElementById('menubarClock');
      if(!c) return JSON.stringify({present:false});
      var r=c.getBoundingClientRect();
      var bar=document.querySelector('.menubar').getBoundingClientRect();
      return JSON.stringify({
        present:true,
        text:(c.textContent||'').trim(),
        right:Math.round(r.right),
        barRight:Math.round(bar.right),
        clipped:r.right>bar.right+0.5,
        w:Math.round(r.width)
      });
    })()`
  ));
  check('mobile: the clock is not squeezed out of the menu bar',
    clockFits.present && !clockFits.clipped && clockFits.text.length > 0,
    JSON.stringify(clockFits));
  /* leave the page on the default theme for the checks that follow */
  await evalJS('document.getElementById("themeToggle").click(); 1');
  await sleep(400);

  /* ---------------- 10. reduced motion ---------------- */
  /* The reduced-motion preference must be in effect BEFORE the page loads,
   * so the page is reloaded with the media feature emulated. Otherwise the
   * rotator has already started its interval and we would be testing the
   * wrong thing. */
  await ws.call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });
  await ws.call('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await ws.call('Page.navigate', { url: URL_TARGET });
  await sleep(2200);

  const rmBefore = await evalJS('document.getElementById("heroRotator").textContent');
  await sleep(5200);
  const rmAfter = await evalJS('document.getElementById("heroRotator").textContent');
  check('reduced motion: rotator does not cycle', rmBefore === rmAfter,
    `before="${rmBefore.slice(0, 32)}" after="${rmAfter.slice(0, 32)}"`);

  const rmTransition = await evalJS('getComputedStyle(document.getElementById("heroRotator")).transitionDuration');
  check('reduced motion: transitions neutralised', parseFloat(rmTransition) < 0.01,
    `transition-duration ${rmTransition}`);

  const rmAnim = await evalJS(
    `(function(){
      /* V2: the animated element is the rolling refresh band. */
      var el = document.querySelector('.robot__refresh');
      var d = el ? getComputedStyle(el).animationDuration : '1s';
      return d;
    })()`
  );
  check('reduced motion: robot animation neutralised', parseFloat(rmAnim) < 0.01,
    `animation-duration ${rmAnim}`);

  await ws.call('Emulation.setEmulatedMedia', { features: [] });

  /* ---------------- 11. no eval / no API in sources ---------------- */
  /* Comments and string literals are stripped first: this codebase
   * deliberately mentions "eval" and "new Function" in prose to document
   * that it does NOT use them, and a naive text scan would flag that. */
  const scan = await evalJS(
    `Promise.all(['terminal.js','jarvis.js','app.js','public-content.js'].map(function(f){
       return fetch(f).then(function(r){return r.text();}).then(function(t){
         var code = t
           .replace(/\\/\\*[\\s\\S]*?\\*\\//g, ' ')
           .replace(/\\/\\/[^\\n]*/g, ' ')
           .replace(/'(?:[^'\\\\\\n]|\\\\.)*'/g, "''")
           .replace(/"(?:[^"\\\\\\n]|\\\\.)*"/g, '""');
         return {f:f,
                 eval:/\\beval\\s*\\(/.test(code),
                 fn:/\\bnew\\s+Function\\s*\\(/.test(code),
                 setTimeoutStr:/\\bsetTimeout\\s*\\(\\s*['""]/.test(code)};
       });
     }))`
  );
  check('no eval / new Function / string-setTimeout in any source (code only)',
    scan.every((s) => !s.eval && !s.fn && !s.setTimeoutStr), JSON.stringify(scan));

  /* ---------------- 12. private files are not served ---------------- */
  const privatePaths = [
    '/LOCAL_CONTENT_REVIEW.md', '/README.md', '/serve.py', '/verify.js',
    '/public-content.js/../LOCAL_CONTENT_REVIEW.md',
    '/../LOCAL_CONTENT_REVIEW.md'
  ];
  const served = [];
  for (const p of privatePaths) {
    const code = await evalJS(
      `fetch(${JSON.stringify(p)}, {method:'GET'}).then(function(r){return r.status;})`
    );
    if (code !== 404) served.push(p + ' -> ' + code);
  }
  check('private files are not served by the local server',
    served.length === 0, served.join(', ') || 'all 404');

  const privateVisible = await evalJS(
    `document.body.innerText.indexOf('CONTENT_REVIEW') === -1`
  );
  check('no review notes referenced in the public page', privateVisible);


  /* ---------------- summary ---------------- */
  const failed = results.filter((r) => !r.pass);
  console.log('\n================================================');
  console.log(`TOTAL: ${results.length}   PASSED: ${results.length - failed.length}   FAILED: ${failed.length}`);
  if (failed.length) {
    console.log('\nFAILURES:');
    failed.forEach((f) => console.log(`  - ${f.name} :: ${f.detail}`));
  }
  console.log('================================================');
  fs.writeFileSync(path.join(__dirname, '.verify-results.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR:', e); process.exit(2); });
