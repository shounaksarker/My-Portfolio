/**
 * Sprint 5 — the shell.
 *
 * Drives the real site and asserts the behaviour the brief specifies: the
 * nine worlds, the dock, the wipe transition, the menu bar, terminal-to-world
 * navigation, manual-scroll synchronisation, the arcade cabinet, the globe,
 * and the reduced-motion and mobile paths.
 *
 *   node scripts/test-sprint5.mjs
 */

import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL || 'http://localhost:3030';
const EXECUTABLE =
  process.env.CHROMIUM_PATH ||
  '/Users/newadmin/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const results = [];
let failures = 0;

function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? ` — ${detail}` : ''}`);
}

const browser = await chromium.launch({ executablePath: EXECUTABLE });

/* ---------- Desktop ---------- */

const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => consoleErrors.push(err.message));

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);

/* -- The menu bar -- */

const menubar = await page.evaluate(() => {
  const bar = document.querySelector('.menubar');
  if (!bar) return null;
  const r = bar.getBoundingClientRect();
  return {
    brand: bar.querySelector('.mb-brand')?.textContent?.trim(),
    app: bar.querySelector('.mb-app')?.textContent?.trim(),
    clock: bar.querySelector('.mb-clock')?.textContent?.trim(),
    top: Math.round(r.top),
    height: Math.round(r.height),
    fixed: getComputedStyle(bar).position === 'fixed',
  };
});
check('the menu bar exists', Boolean(menubar));
check('the menu bar is fixed to the top', menubar?.fixed);
check('the menu bar sits at the top', menubar?.top === 0, `top ${menubar?.top}`);
check('the menu bar names the system', menubar?.brand === 'shounak_os', menubar?.brand);
check('the menu bar shows a clock', /^\d{2}:\d{2}$/.test(menubar?.clock || ''), menubar?.clock);

/* -- The dock -- */

const dock = await page.evaluate(() => {
  const items = [...document.querySelectorAll('.dock-item')];
  const row = document.querySelector('.dock-row');
  return {
    count: items.length,
    ids: items.map((b) => b.dataset.world),
    marks: items.map((b) => b.dataset.mark),
    tips: items.map((b) => b.querySelector('.dock-tip')?.textContent),
    labels: items.map((b) => b.getAttribute('aria-label')),
    rowFixed: row ? getComputedStyle(row.closest('.dock')).position === 'fixed' : false,
    atBottom: (() => {
      const el = document.querySelector('.dock');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return Math.abs(r.bottom - window.innerHeight) < 2;
    })(),
  };
});
check('the dock holds nine worlds', dock.count === 9, String(dock.count));
check(
  'the dock lists the worlds in order',
  JSON.stringify(dock.ids) ===
    JSON.stringify([
      'desk',
      'notebook',
      'badges',
      'bench',
      'projects',
      'arcade',
      'museum',
      'globe',
      'window',
    ]),
  dock.ids.join(','),
);
check('every dock button has a mark', dock.marks.every((m) => Boolean(m)), dock.marks.join(''));
check('every dock button has a tip', dock.tips.every(Boolean), dock.tips.join(','));
check(
  'every dock button has an accessible label',
  dock.labels.every((l) => /^Open /.test(l || '')),
  dock.labels.join(','),
);
check('the dock is fixed to the bottom', dock.rowFixed && dock.atBottom);

/* -- The wipe -- */

const wipe = await page.evaluate(() => {
  const el = document.querySelector('.wipe');
  if (!el) return null;
  return {
    cells: el.querySelectorAll('.wipe-cell').length,
    position: getComputedStyle(el).position,
    pointer: getComputedStyle(el).pointerEvents,
  };
});
check('the wipe layer exists', Boolean(wipe));
check('the wipe has twelve cells', wipe?.cells === 12, String(wipe?.cells));
check('the wipe is fixed to the screen', wipe?.position === 'fixed');
check('the wipe does not catch clicks', wipe?.pointer === 'none');

/* -- Dock navigation -- */

for (const world of ['museum', 'arcade', 'globe', 'badges']) {
  await page.click(`.dock-item[data-world="${world}"]`);
  await page.waitForTimeout(1400);
  const landed = await page.evaluate((id) => {
    const section = document.querySelector(`main [data-world="${id}"]`);
    const r = section?.getBoundingClientRect();
    return {
      current: window.shounakShell?.current,
      active: document.querySelector(`.dock-item[data-world="${id}"]`)?.classList.contains('on'),
      aria: document
        .querySelector(`.dock-item[data-world="${id}"]`)
        ?.getAttribute('aria-current'),
      top: r ? Math.round(r.top) : null,
      hash: window.location.hash,
    };
  }, world);
  check(`the dock opens ${world}`, landed.current === world, `current ${landed.current}`);
  check(`the dock marks ${world} active`, landed.active && landed.aria === 'true');
  check(
    `the dock scrolls ${world} into view`,
    landed.top !== null && Math.abs(landed.top) < 140,
    `top ${landed.top}`,
  );
  check(`the URL follows ${world}`, landed.hash.length > 1, landed.hash);
}

/* -- The menu bar label follows the world -- */

const labelAfter = await page.evaluate(
  () => document.querySelector('.mb-app')?.textContent?.trim(),
);
check('the menu bar names the open world', Boolean(labelAfter) && labelAfter !== 'the front desk — who this is', labelAfter);

/* -- Manual scrolling moves the active state -- */

await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
await page.waitForTimeout(400);
await page.evaluate(() => {
  const section = document.querySelector('main [data-world="projects"]');
  window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY + 40, behavior: 'auto' });
});
await page.waitForTimeout(700);
const afterScroll = await page.evaluate(() => ({
  current: window.shounakShell?.current,
  active: document.querySelector('.dock-item.on')?.dataset.world,
}));
check(
  'scrolling by hand moves the active world',
  afterScroll.active === 'projects',
  `active ${afterScroll.active}`,
);

/* -- Terminal navigation -- */

await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
await page.waitForTimeout(300);
await page.waitForFunction(
  () => document.getElementById('terminal-output')?.dataset.booted === 'true',
  null,
  { timeout: 15000 },
);
await page.fill('#terminal-input', 'open arcade');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(1600);
const afterTerminal = await page.evaluate(() => ({
  current: window.shounakShell?.current,
  active: document.querySelector('.dock-item.on')?.dataset.world,
  hash: window.location.hash,
  output: document.querySelector('#terminal-output')?.textContent?.slice(-160),
}));
check('the terminal opens a world', afterTerminal.current === 'arcade', afterTerminal.current);
check('the terminal opening marks the dock', afterTerminal.active === 'arcade', afterTerminal.active);
check('the terminal opening updates the URL', afterTerminal.hash === '#arcade', afterTerminal.hash);
check(
  'the terminal says which world it opened',
  (afterTerminal.output || '').includes('arcade'),
  afterTerminal.output,
);

/* -- The arcade -- */

const arcade = await page.evaluate(() => {
  const canvas = document.querySelector('#arcade-canvas');
  const overlay = document.querySelector('#arcade-overlay');
  const start = document.querySelector('#arcade-start');
  return {
    canvas: Boolean(canvas),
    width: canvas?.width,
    height: canvas?.height,
    overlayVisible: overlay ? !overlay.hidden : false,
    startText: start?.textContent?.trim(),
    carts: [...document.querySelectorAll('[data-cart]')].map((b) => b.dataset.cart),
    leaderboard: [...document.querySelectorAll('.scoreboard__row')].length,
  };
});
check('the cabinet has a screen', arcade.canvas && arcade.width === 320 && arcade.height === 240);
check('the cabinet asks for start', arcade.overlayVisible && arcade.startText === 'START', arcade.startText);
check('the cabinet has two cartridges', arcade.carts.length === 2, arcade.carts.join(','));
check('the cabinet has a leaderboard', arcade.leaderboard >= 4, String(arcade.leaderboard));

await page.click('#arcade-start');
await page.waitForTimeout(500);
const playing = await page.evaluate(() => ({
  overlay: document.querySelector('#arcade-overlay')?.hidden,
  score: document.querySelector('#arcade-score')?.textContent,
  lives: document.querySelector('#arcade-lives')?.textContent,
}));
check('pressing start hides the overlay', playing.overlay === true);
check('the HUD shows a score', /^\d{4}$/.test(playing.score || ''), playing.score);
check('the HUD shows lives', (playing.lives || '').length >= 1, playing.lives);

// Firing should raise the score.
await page.keyboard.press('Space');
await page.waitForTimeout(400);
const fired = await page.evaluate(() => document.querySelector('#arcade-score')?.textContent);
check('the cabinet scores a hit', fired !== '0000', fired);

// Choosing the other cartridge reloads the cabinet.
await page.click('[data-cart="fintracker"]');
await page.waitForTimeout(600);
const swapped = await page.evaluate(() => ({
  pressed: document.querySelector('[data-cart="fintracker"]')?.getAttribute('aria-pressed'),
  other: document.querySelector('[data-cart="prizebond"]')?.getAttribute('aria-pressed'),
  overlay: document.querySelector('#arcade-overlay')?.hidden,
}));
check('choosing a cartridge selects it', swapped.pressed === 'true');
check('only one cartridge is selected', swapped.other === 'false');
check('the cabinet restarts on a new cartridge', swapped.overlay === true);

/* -- The globe -- */

await page.click('.dock-item[data-world="globe"]');
await page.waitForTimeout(1800);
const globe = await page.evaluate(() => ({
  canvas: Boolean(document.querySelector('#globe-canvas')),
  pins: [...document.querySelectorAll('[data-pin]')].map((b) => b.dataset.pin),
  pressed: document.querySelector('[data-pin]')?.getAttribute('aria-pressed'),
  hasThree: Boolean(window.shounakGlobe),
}));
check('the globe has a canvas', globe.canvas);
check('the globe has four pins', globe.pins.length === 4, globe.pins.join(','));
check('the globe pins the real places', globe.pins.includes('dhaka') && globe.pins.includes('nepal'), globe.pins.join(','));
check('the globe module is running', globe.hasThree);
check('a pin starts selected', globe.pressed === 'true');

await page.click('[data-pin="kolkata"]');
await page.waitForTimeout(300);
const picked = await page.evaluate(() => ({
  k: document.querySelector('[data-pin="kolkata"]')?.getAttribute('aria-pressed'),
  d: document.querySelector('[data-pin="dhaka"]')?.getAttribute('aria-pressed'),
}));
check('picking a pin selects only that pin', picked.k === 'true' && picked.d === 'false');

/* -- Deep link -- */

await page.goto(`${BASE}/#arcade`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const deep = await page.evaluate(() => ({
  top: Math.round(
    document.querySelector('main [data-world="arcade"]')?.getBoundingClientRect().top ?? 999,
  ),
}));
check('a deep link opens the right world', Math.abs(deep.top) < 200, `top ${deep.top}`);

/* -- The world faces -- */

// Each world declares the face its headings are written in. The face is
// fetched when the world opens, so the world is opened first and the face is
// checked afterwards.
const WORLD_FACES = [
  ['badges', 'Bebas Neue', '#experience .section__title'],
  ['bench', 'Archivo Black', '#workshop .section__title'],
  ['arcade', 'Press Start 2P', '#arcade .section__title'],
  ['museum', 'Playfair Display', '.museum__title'],
  ['window', 'Share Tech Mono', '#contact .last-call__title'],
];

for (const [world, face, selector] of WORLD_FACES) {
  await page.click(`.dock-item[data-world="${world}"]`);
  await page.waitForTimeout(1400);
  const state = await page.evaluate(
    ({ sel, name }) => {
      // A face registered through the FontFace API keeps the quotes it was
      // declared with, so the families are compared unquoted.
      const loaded = [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/["']/g, ''));
      const node = document.querySelector(sel);
      return {
        loaded: loaded.includes(name),
        applied: node ? getComputedStyle(node).fontFamily : null,
      };
    },
    { sel: selector, name: face },
  );
  check(`${face} loads when ${world} opens`, state.loaded, face);
  check(
    `the ${world} world is written in ${face}`,
    (state.applied || '').includes(face),
    state.applied,
  );
}

check('no console errors on the homepage', consoleErrors.length === 0, consoleErrors.join(' | '));

await context.close();

/* ---------- Reduced motion ---------- */

const reducedContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const reducedPage = await reducedContext.newPage();
const reducedErrors = [];
reducedPage.on('pageerror', (err) => reducedErrors.push(err.message));
await reducedPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await reducedPage.waitForTimeout(700);

const reducedWipe = await reducedPage.evaluate(() => {
  const cell = document.querySelector('.wipe-cell');
  const style = cell ? getComputedStyle(cell) : null;
  return {
    duration: style?.animationDuration,
    cells: document.querySelectorAll('.wipe-cell').length,
  };
});
// The browser reports 0.01ms as 1e-06s, so the check is on the number rather
// than on the exact string.
const wipeSeconds = Number.parseFloat(reducedWipe.duration || '1');
check(
  'reduced motion shortens the wipe',
  wipeSeconds < 0.05,
  reducedWipe.duration,
);

await reducedPage.click('.dock-item[data-world="museum"]');
await reducedPage.waitForTimeout(900);
const reducedLanded = await reducedPage.evaluate(() => ({
  current: window.shounakShell?.current,
  top: Math.round(
    document.querySelector('main [data-world="museum"]')?.getBoundingClientRect().top ?? 999,
  ),
}));
check('reduced motion still changes world', reducedLanded.current === 'museum', reducedLanded.current);
check('reduced motion still scrolls to the world', Math.abs(reducedLanded.top) < 200, `top ${reducedLanded.top}`);
check('no console errors under reduced motion', reducedErrors.length === 0, reducedErrors.join(' | '));
await reducedContext.close();

/* ---------- Mobile ---------- */

const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const mobilePage = await mobileContext.newPage();
const mobileErrors = [];
mobilePage.on('pageerror', (err) => mobileErrors.push(err.message));
await mobilePage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await mobilePage.waitForTimeout(700);

const mobileDock = await mobilePage.evaluate(() => {
  const items = [...document.querySelectorAll('.dock-item')];
  const row = document.querySelector('.dock-row');
  return {
    count: items.length,
    size: items[0] ? Math.round(items[0].getBoundingClientRect().width) : 0,
    rowOverflow: row ? getComputedStyle(row).overflowX : '',
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  };
});
check('the dock keeps all nine worlds on a phone', mobileDock.count === 9, String(mobileDock.count));
check('the dock fits on a phone', mobileDock.scrollWidth <= mobileDock.clientWidth, `${mobileDock.scrollWidth} > ${mobileDock.clientWidth}`);

await mobilePage.click('.dock-item[data-world="arcade"]');
await mobilePage.waitForTimeout(1400);
const mobileLanded = await mobilePage.evaluate(() => ({
  current: window.shounakShell?.current,
  top: Math.round(
    document.querySelector('main [data-world="arcade"]')?.getBoundingClientRect().top ?? 999,
  ),
}));
check('the phone can open a world', mobileLanded.current === 'arcade', mobileLanded.current);
check('the phone scrolls to the world', Math.abs(mobileLanded.top) < 200, `top ${mobileLanded.top}`);

const mobileArcade = await mobilePage.evaluate(() => {
  const canvas = document.querySelector('#arcade-canvas');
  const r = canvas?.getBoundingClientRect();
  return {
    width: r ? Math.round(r.width) : 0,
    fits: r ? r.width <= window.innerWidth : false,
  };
});
check('the cabinet fits on a phone', mobileArcade.fits, String(mobileArcade.width));
check('no console errors on the phone', mobileErrors.length === 0, mobileErrors.join(' | '));
await mobileContext.close();

await browser.close();

console.log(`\n${results.length - failures}/${results.length} checks passed`);
if (failures) {
  console.log('\nFailures:');
  for (const r of results.filter((r) => !r.ok)) console.log(` - ${r.name} ${r.detail}`);
}
process.exit(failures ? 1 : 0);
