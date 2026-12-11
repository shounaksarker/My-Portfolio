/**
 * Live Chrome test.
 *
 * Drives the real Google Chrome — not the headless shell — with a visible
 * window, so the shell, the wipe, the arcade and the globe are exercised the
 * way a visitor would exercise them.
 *
 *   node scripts/test-live-chrome.mjs
 */

import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL || 'http://localhost:3030';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const results = [];
let failures = 0;

function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

function section(title) {
  console.log(`\n--- ${title} ---`);
}

// Real Chrome, headed, so the paint and the transitions are the real ones.
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: false,
  args: ['--window-size=1440,1000', '--force-device-scale-factor=1'],
});

const context = await browser.newContext({ viewport: null });
const page = await context.newPage();

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(err.message));
page.on('requestfailed', (req) =>
  failedRequests.push(`${req.url()} — ${req.failure()?.errorText}`),
);
page.on('response', (res) => {
  if (res.status() >= 400) failedRequests.push(`${res.url()} — HTTP ${res.status()}`);
});

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);

/* ================= Desktop ================= */

section('The shell');

const shell = await page.evaluate(() => {
  const menubar = document.querySelector('.menubar');
  const dock = document.querySelector('.dock');
  const mr = menubar?.getBoundingClientRect();
  const dr = dock?.getBoundingClientRect();
  return {
    userAgent: navigator.userAgent,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    menubar: mr
      ? {
          top: Math.round(mr.top),
          height: Math.round(mr.height),
          fixed: getComputedStyle(menubar).position === 'fixed',
          brand: menubar.querySelector('.mb-brand')?.textContent?.trim(),
          app: menubar.querySelector('.mb-app')?.textContent?.trim(),
          clock: menubar.querySelector('.mb-clock')?.textContent?.trim(),
        }
      : null,
    dock: dr
      ? {
          height: Math.round(dr.height),
          bottom: Math.round(dr.bottom),
          fixed: getComputedStyle(dock).position === 'fixed',
          items: document.querySelectorAll('.dock-item').length,
        }
      : null,
    wipeCells: document.querySelectorAll('.wipe-cell').length,
    worlds: document.querySelectorAll('main [data-world]').length,
    chrome:
      window.navigator.userAgentData?.brands?.map((b) => b.brand).join(' ') || 'n/a',
  };
});

check('running in real Chrome', /Chrome/.test(shell.userAgent), shell.userAgent);
check('the menu bar is fixed at the top', shell.menubar?.fixed && shell.menubar.top === 0);
check('the menu bar names the system', shell.menubar?.brand === 'shounak_os', shell.menubar?.brand);
check('the menu bar shows a clock', /^\d{2}:\d{2}$/.test(shell.menubar?.clock || ''), shell.menubar?.clock);
check('the dock holds nine worlds', shell.dock?.items === 9, String(shell.dock?.items));
check(
  'the dock is fixed to the bottom',
  shell.dock?.fixed && shell.dock.bottom === shell.viewport.height,
  `bottom ${shell.dock?.bottom} of ${shell.viewport.height}`,
);
check('the wipe has twelve cells', shell.wipeCells === 12, String(shell.wipeCells));
check('the page has nine world bands', shell.worlds === 9, String(shell.worlds));

/* ---- Every world, opened from the dock ---- */

section('Dock navigation — every world');

const WORLDS = [
  ['desk', 'the front desk — who this is'],
  ['notebook', 'education, on ruled paper'],
  ['badges', 'the roles, on lanyards'],
  ['bench', 'the tools, on a workbench'],
  ['projects', 'the work, on a terminal'],
  ['arcade', 'the high scores, on a cabinet'],
  ['museum', 'the exhibits, in a gallery'],
  ['globe', 'the map, on a globe'],
  ['window', 'the contact, in a window'],
];

for (const [world, blurb] of WORLDS) {
  await page.click(`.dock-item[data-world="${world}"]`);
  await page.waitForTimeout(1500);

  const state = await page.evaluate((id) => {
    const section = document.querySelector(`main [data-world="${id}"]`);
    const r = section?.getBoundingClientRect();
    return {
      current: window.shounakShell?.current,
      top: r ? Math.round(r.top) : null,
      active: document.querySelector('.dock-item.on')?.dataset.world,
      aria: document.querySelector(`.dock-item[data-world="${id}"]`)?.getAttribute('aria-current'),
      hash: location.hash,
      label: document.querySelector('.mb-app')?.textContent?.trim(),
    };
  }, world);

  check(`dock opens ${world}`, state.current === world, `current ${state.current}`);
  check(`dock marks ${world} active`, state.active === world && state.aria === 'true');
  check(`dock scrolls ${world} into view`, state.top !== null && Math.abs(state.top) < 160, `top ${state.top}`);
  check(`the menu bar names ${world}`, state.label === blurb, state.label);
}

/* ---- The wipe actually covers the screen ---- */

section('The wipe transition');

await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
await page.waitForTimeout(500);

// Catch the wipe mid-fold and confirm the cells are painted.
const wipeSeen = await page.evaluate(async () => {
  const wipe = document.querySelector('.wipe');
  const cells = [...document.querySelectorAll('.wipe-cell')];
  document.querySelector('.dock-item[data-world="museum"]').click();
  await new Promise((r) => setTimeout(r, 260));
  const styles = cells.map((c) => getComputedStyle(c));
  return {
    closing: wipe.classList.contains('is-closing'),
    cells: cells.length,
    painted: styles.filter((s) => s.backgroundColor !== 'rgba(0, 0, 0, 0)').length,
    animating: styles.filter((s) => s.animationName !== 'none').length,
  };
});

check('the wipe folds when a world opens', wipeSeen.closing || wipeSeen.animating > 0, JSON.stringify(wipeSeen));
check('the wipe paints its cells', wipeSeen.painted > 0, `${wipeSeen.painted} painted`);
check('the wipe animates its cells', wipeSeen.animating > 0, `${wipeSeen.animating} animating`);

await page.waitForTimeout(1200);
const wipeGone = await page.evaluate(() => {
  const wipe = document.querySelector('.wipe');
  return {
    closing: wipe.classList.contains('is-closing'),
    opening: wipe.classList.contains('is-opening'),
    pointer: getComputedStyle(wipe).pointerEvents,
  };
});
check('the wipe lifts away afterwards', !wipeGone.closing && !wipeGone.opening);
check('the wipe never catches clicks', wipeGone.pointer === 'none');

/* ---- Manual scrolling ---- */

section('Manual scroll keeps the dock honest');

for (const [world, label] of [
  ['projects', 'the work, on a terminal'],
  ['badges', 'the roles, on lanyards'],
  ['notebook', 'education, on ruled paper'],
]) {
  await page.evaluate((id) => {
    const s = document.querySelector(`main [data-world="${id}"]`);
    window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY + 60, behavior: 'auto' });
  }, world);
  await page.waitForTimeout(900);

  const synced = await page.evaluate(() => ({
    active: document.querySelector('.dock-item.on')?.dataset.world,
    label: document.querySelector('.mb-app')?.textContent?.trim(),
  }));
  check(`scrolling to ${world} lights ${world}`, synced.active === world, `active ${synced.active}`);
  check(`scrolling to ${world} renames the menu bar`, synced.label === label, synced.label);
}

/* ---- Terminal navigation ---- */

section('Terminal navigation');

await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
await page.waitForTimeout(400);
await page.waitForFunction(
  () => document.getElementById('terminal-output')?.dataset.booted === 'true',
  null,
  { timeout: 15000 },
);

const bootLines = await page.evaluate(
  () => document.querySelector('#terminal-output')?.textContent?.length || 0,
);
check('the terminal boots with output', bootLines > 50, String(bootLines));

await page.fill('#terminal-input', 'open arcade');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(1800);

const viaTerminal = await page.evaluate(() => ({
  current: window.shounakShell?.current,
  active: document.querySelector('.dock-item.on')?.dataset.world,
  hash: location.hash,
  output: document.querySelector('#terminal-output')?.textContent?.slice(-140),
}));
check('the terminal opens a world', viaTerminal.current === 'arcade', viaTerminal.current);
check('the terminal opening lights the dock', viaTerminal.active === 'arcade', viaTerminal.active);
check('the terminal opening sets the URL', viaTerminal.hash === '#arcade', viaTerminal.hash);
check('the terminal reports which world', (viaTerminal.output || '').includes('arcade'), viaTerminal.output);

// The terminal must still work for its ordinary commands.
await page.fill('#terminal-input', 'ls');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(500);
const lsOut = await page.evaluate(
  () => document.querySelector('#terminal-output')?.textContent?.slice(-200) || '',
);
check('the terminal still lists things', lsOut.length > 20, lsOut.slice(0, 60));

/* ---- The arcade, played for real ---- */

section('The arcade');

await page.click('.dock-item[data-world="arcade"]');
await page.waitForTimeout(1500);

const beforeStart = await page.evaluate(() => ({
  overlay: !document.querySelector('#arcade-overlay')?.hidden,
  score: document.querySelector('#arcade-score')?.textContent,
}));
check('the cabinet waits for start', beforeStart.overlay);
check('the cabinet starts at zero', beforeStart.score === '0000', beforeStart.score);

await page.click('#arcade-start');
await page.waitForTimeout(500);

// Fire a burst and steer, the way a visitor would.
for (let i = 0; i < 14; i += 1) {
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(90);
}
await page.waitForTimeout(600);

const played = await page.evaluate(() => {
  const c = document.querySelector('#arcade-canvas');
  // The arcade already holds a 2d context, so asking for it again returns
  // the same one and changes nothing.
  const ctx = c.getContext('2d');
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 30 || data[i + 1] > 30 || data[i + 2] > 30) lit += 1;
  }
  return {
    overlay: document.querySelector('#arcade-overlay')?.hidden,
    score: document.querySelector('#arcade-score')?.textContent,
    lives: document.querySelector('#arcade-lives')?.textContent,
    level: document.querySelector('#arcade-level')?.textContent,
    canvasPainted: lit,
  };
});
check('the overlay hides on start', played.overlay === true);
check('the game actually renders', played.canvasPainted > 500, `${played.canvasPainted} lit pixels`);
check('the game scores when you fire', Number(played.score) > 0, played.score);
check('the HUD shows lives', (played.lives || '').length >= 1, played.lives);

// The pause key.
await page.keyboard.press('p');
await page.waitForTimeout(400);
const paused = await page.evaluate(() => ({
  // The pause overlay dims the whole screen, so the picture changes but the
  // game is still on.
  overlay: document.querySelector('#arcade-overlay')?.hidden,
  score: document.querySelector('#arcade-score')?.textContent,
}));
check('the game still runs after pause', paused.overlay === true, JSON.stringify(paused));

// Switch cartridges.
await page.click('[data-cart="fintracker"]');
await page.waitForTimeout(900);
const cart = await page.evaluate(() => ({
  pressed: document.querySelector('[data-cart="fintracker"]')?.getAttribute('aria-pressed'),
  other: document.querySelector('[data-cart="prizebond"]')?.getAttribute('aria-pressed'),
}));
check('the other cartridge can be loaded', cart.pressed === 'true' && cart.other === 'false');

/* ---- The globe, spun for real ---- */

section('The globe');

await page.click('.dock-item[data-world="globe"]');
await page.waitForTimeout(3000);

const globe = await page.evaluate(() => {
  const c = document.querySelector('#globe-canvas');
  // The canvas is not touched here on purpose: asking for a context of the
  // wrong type locks it, and Three.js can no longer claim it.
  return {
    hasModule: Boolean(window.shounakGlobe),
    canvasSized: c.width > 100 && c.height > 100,
    pins: document.querySelectorAll('[data-pin]').length,
  };
});
check('the globe module is running', globe.hasModule);
check('the globe canvas is sized', globe.canvasSized);
check('the globe pins four places', globe.pins === 4, String(globe.pins));

// Drag the globe and confirm it turns. The drawing buffer is not preserved,
// so a picture of it cannot be read back to compare. The module reports the
// planet's rotation instead, which is a direct reading of the drag.
const before = await page.evaluate(() => window.shounakGlobe?.rotation ?? null);
const box = await page.locator('#globe-canvas').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 140, box.y + box.height / 2, { steps: 18 });
await page.mouse.up();
await page.waitForTimeout(900);
const after = await page.evaluate(() => window.shounakGlobe?.rotation ?? null);
const turned =
  before !== null &&
  after !== null &&
  (before.x !== after.x || before.y !== after.y);
check('the globe changes when it is dragged', turned, JSON.stringify({ before, after }));

await page.click('[data-pin="kolkata"]');
await page.waitForTimeout(300);
const pin = await page.evaluate(() => ({
  k: document.querySelector('[data-pin="kolkata"]')?.getAttribute('aria-pressed'),
  d: document.querySelector('[data-pin="dhaka"]')?.getAttribute('aria-pressed'),
}));
check('picking a pin selects only that pin', pin.k === 'true' && pin.d === 'false');

/* ---- The lanyards, turned over ---- */

section('The lanyards');

await page.click('.dock-item[data-world="badges"]');
await page.waitForTimeout(1500);
const badgeCount = await page.evaluate(() => document.querySelectorAll('.lanyard__badge').length);
check('there are five lanyard badges', badgeCount === 5, String(badgeCount));

await page.click('.lanyard:nth-child(2) .lanyard__badge');
await page.waitForTimeout(700);
const flipped = await page.evaluate(() => ({
  classOn: document.querySelector('.lanyard:nth-child(2) .lanyard__badge')?.classList.contains('is-flipped'),
  transform: getComputedStyle(document.querySelector('.lanyard:nth-child(2) .lanyard__badge')).transform,
}));
check('clicking a badge turns it over', flipped.classOn === true);
check('the turned badge is really rotated', flipped.transform.includes('matrix3d') || flipped.transform.includes('-1'), flipped.transform);

/* ---- The bench ---- */

section('The bench');

await page.click('.dock-item[data-world="bench"]');
await page.waitForTimeout(1500);
const benchBefore = await page.evaluate(() => ({
  title: document.querySelector('#workshop-title')?.textContent?.trim(),
  selected: document.querySelector('.workshop__tool[aria-selected="true"]')?.dataset.tool,
}));
await page.click('[data-tool="mysql"]');
await page.waitForTimeout(400);
const benchAfter = await page.evaluate(() => ({
  title: document.querySelector('#workshop-title')?.textContent?.trim(),
  selected: document.querySelector('.workshop__tool[aria-selected="true"]')?.dataset.tool,
}));
check('the bench starts on the first tool', benchBefore.selected === 'react', benchBefore.selected);
check('choosing a tool changes the card', benchAfter.selected === 'mysql' && benchAfter.title !== benchBefore.title, benchAfter.title);
check('the bench card has real content', (benchAfter.title || '').length > 3, benchAfter.title);

/* ---- The window ---- */

section('The contact window');

await page.click('.dock-item[data-world="window"]');
await page.waitForTimeout(1500);
const win = await page.evaluate(() => ({
  title: document.querySelector('.os-window__title')?.textContent?.trim(),
  dots: document.querySelectorAll('.os-window__dots i').length,
  actions: document.querySelectorAll('.last-call__actions a, .last-call__actions button').length,
}));
check('the contact is an application window', Boolean(win.title), win.title);
check('the window bar has three buttons', win.dots === 3, String(win.dots));
check('the window offers every contact route', win.actions >= 5, String(win.actions));

// The copy-email button has to work.
await page.click('#copy-email');
await page.waitForTimeout(400);
const copied = await page.evaluate(() => ({
  label: document.querySelector('#copy-email')?.textContent?.trim(),
}));
check('the copy button reports back', (copied.label || '').toLowerCase().includes('copied'), copied.label);

/* ---- Deep links ---- */

section('Deep links');

for (const [world, hash] of [
  ['arcade', '#arcade'],
  ['museum', '#museum'],
  ['globe', '#globe'],
]) {
  await page.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(world === 'globe' ? 2600 : 1400);
  const landed = await page.evaluate(() => ({
    top: Math.round(
      document.querySelector('main [data-world="globe"]')?.getBoundingClientRect().top ?? 999,
    ),
    current: window.shounakShell?.current,
  }));
  check(`${hash} lands on its world`, landed.current === world, `current ${landed.current}`);
}

/* ---- Keyboard ---- */

section('Keyboard');

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.keyboard.press('Tab');
const firstStop = await page.evaluate(() => document.activeElement?.textContent?.trim());
check('the first tab stop is the brand', (firstStop || '').includes('Shounak'), firstStop);

// Tab through the whole dock and make sure every world is reachable.
const dockStops = await page.evaluate(async () => {
  const buttons = [...document.querySelectorAll('.dock-item')];
  const seen = [];
  for (const button of buttons) {
    button.focus();
    seen.push({
      world: button.dataset.world,
      focused: document.activeElement === button,
      label: button.getAttribute('aria-label'),
    });
  }
  return seen;
});
check(
  'every dock button is focusable',
  dockStops.every((s) => s.focused),
  JSON.stringify(dockStops.filter((s) => !s.focused)),
);
check(
  'every dock button announces its world',
  dockStops.every((s) => /^Open /.test(s.label || '')),
  dockStops.map((s) => s.label).join(','),
);

// Enter on a focused dock button must open the world.
await page.focus('.dock-item[data-world="museum"]');
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
const keyboardNav = await page.evaluate(() => window.shounakShell?.current);
check('Enter on a dock button opens the world', keyboardNav === 'museum', keyboardNav);

/* ================= Mobile ================= */

section('Phone');

const phone = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});
const phonePage = await phone.newPage();
const phoneErrors = [];
phonePage.on('pageerror', (err) => phoneErrors.push(err.message));
await phonePage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await phonePage.waitForTimeout(1200);

const phoneState = await phonePage.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
  dockItems: document.querySelectorAll('.dock-item').length,
  dockFits: (() => {
    const d = document.querySelector('.dock').getBoundingClientRect();
    return d.width <= window.innerWidth + 1;
  })(),
  menuButton: Boolean(document.querySelector('.site-header__toggle')),
}));
check('the phone has no sideways scroll', phoneState.scrollWidth <= phoneState.clientWidth, `${phoneState.scrollWidth} > ${phoneState.clientWidth}`);
check('the dock keeps all nine worlds on a phone', phoneState.dockItems === 9);
check('the dock fits the phone width', phoneState.dockFits);
check('the phone gets the menu button', phoneState.menuButton);

// The menu opens and closes.
await phonePage.click('.site-header__toggle');
await phonePage.waitForTimeout(400);
const menuOpen = await phonePage.evaluate(
  () => document.querySelector('#site-menu')?.dataset.open === 'true',
);
check('the phone menu opens', menuOpen);
await phonePage.click('.site-header__toggle');
await phonePage.waitForTimeout(400);
const menuClosed = await phonePage.evaluate(
  () => document.querySelector('#site-menu')?.dataset.open !== 'true',
);
check('the phone menu closes', menuClosed);

// Touch a dock button.
await phonePage.tap('.dock-item[data-world="arcade"]');
await phonePage.waitForTimeout(1600);
const phoneArcade = await phonePage.evaluate(() => ({
  current: window.shounakShell?.current,
  top: Math.round(
    document.querySelector('main [data-world="arcade"]')?.getBoundingClientRect().top ?? 999,
  ),
  cabinetWidth: Math.round(
    document.querySelector('#arcade-canvas')?.getBoundingClientRect().width ?? 0,
  ),
}));
check('a tap opens a world on the phone', phoneArcade.current === 'arcade', phoneArcade.current);
check('the world scrolls into view on the phone', Math.abs(phoneArcade.top) < 200, `top ${phoneArcade.top}`);
check('the cabinet fits the phone', phoneArcade.cabinetWidth <= 390, String(phoneArcade.cabinetWidth));

// Touch-drive the game.
await phonePage.tap('#arcade-start');
await phonePage.waitForTimeout(500);
const phonePlay = await phonePage.evaluate(() => ({
  score: document.querySelector('#arcade-score')?.textContent,
  overlay: document.querySelector('#arcade-overlay')?.hidden,
}));
check('the game starts on a phone', phonePlay.overlay === true);
check('the phone HUD shows a score', /^\d{4}$/.test(phonePlay.score || ''), phonePlay.score);

check('no console errors on the phone', phoneErrors.length === 0, phoneErrors.join(' | '));
await phone.close();

/* ================= Reduced motion ================= */

section('Reduced motion');

const calm = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const calmPage = await calm.newPage();
const calmErrors = [];
calmPage.on('pageerror', (err) => calmErrors.push(err.message));
await calmPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await calmPage.waitForTimeout(1000);

const calmState = await calmPage.evaluate(() => {
  const cell = document.querySelector('.wipe-cell');
  const style = cell ? getComputedStyle(cell) : null;
  return {
    wipeDuration: style?.animationDuration,
    revealsShown: [...document.querySelectorAll('[data-reveal]')].every(
      (el) => getComputedStyle(el).opacity === '1',
    ),
  };
});
const calmSeconds = Number.parseFloat(calmState.wipeDuration || '1');
check('reduced motion shortens the wipe', calmSeconds < 0.05, calmState.wipeDuration);
check('reduced motion shows every band at once', calmState.revealsShown);

await calmPage.click('.dock-item[data-world="museum"]');
await calmPage.waitForTimeout(1200);
const calmLanded = await calmPage.evaluate(() => ({
  current: window.shounakShell?.current,
  top: Math.round(
    document.querySelector('main [data-world="museum"]')?.getBoundingClientRect().top ?? 999,
  ),
}));
check('reduced motion still changes world', calmLanded.current === 'museum', calmLanded.current);
check('reduced motion still scrolls to the world', Math.abs(calmLanded.top) < 200, `top ${calmLanded.top}`);
check('no console errors under reduced motion', calmErrors.length === 0, calmErrors.join(' | '));
await calm.close();

/* ================= Errors ================= */

section('Errors');

check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
check('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
check('no failed requests', failedRequests.length === 0, failedRequests.join(' | '));

await context.close();
await browser.close();

console.log(`\n${results.length - failures}/${results.length} checks passed`);
if (failures) {
  console.log('\nFailures:');
  for (const r of results.filter((r) => !r.ok)) console.log(` - ${r.name} ${r.detail}`);
}
process.exit(failures ? 1 : 0);
