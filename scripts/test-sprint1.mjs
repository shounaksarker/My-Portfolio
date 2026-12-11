/**
 * Sprint 1 acceptance checks — fonts, scroll reveals, hero parallax and the
 * terminal boot sequence.
 *
 * Drives the real site in headless Chromium and asserts the behaviour that
 * Sprint 1 is supposed to deliver.
 *
 *   BASE_URL=http://localhost:3030 node scripts/test-sprint1.mjs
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

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

const consoleErrors = [];
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });

/* ---------------- Fonts ---------------- */

// Wait for the fonts the page actually uses to finish loading.
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);

const fontState = await page.evaluate(() => {
  const loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
  const family = (selector) => {
    const node = document.querySelector(selector);
    return node ? getComputedStyle(node).fontFamily : null;
  };
  return {
    loaded,
    signature: family('.signature'),
    // Sprint 5 gave every band its own face, so each contract is sampled
    // from the element that actually carries it rather than from whichever
    // one happens to come first on the page.
    sectionTitle: family('#projects .section__title'),
    eyebrow: family('#projects .section__eyebrow'),
    deskTitle: family('.desk-note__title'),
    projectTitle: family('.project__title'),
    mono: family('.terminal__title'),
  };
});

for (const face of [
  'Instrument Serif',
  'Caveat',
  'Chakra Petch',
  'JetBrains Mono',
  'Permanent Marker',
  'Courier Prime',
]) {
  check(`${face} loads`, fontState.loaded.includes(face), fontState.loaded.join(', '));
}

check(
  'signature uses the display serif',
  /Instrument Serif/.test(fontState.signature || ''),
  fontState.signature,
);
// Sprint 4 gave the section headings the marker pen. A display serif is
// refined but it has no voice at display size; a marker does.
check(
  'section titles use the marker face',
  /Permanent Marker/.test(fontState.sectionTitle || ''),
  fontState.sectionTitle,
);
check(
  'eyebrows use the technical face',
  /Chakra Petch/.test(fontState.eyebrow || ''),
  fontState.eyebrow,
);
check(
  'the handwritten accent uses Caveat, not a system fallback',
  /Caveat/.test(fontState.deskTitle || ''),
  fontState.deskTitle,
);
// Sprint 2 gave each section its own type voice; the Projects section speaks
// in the terminal's mono face rather than the shared display serif.
check(
  'project titles use a self-hosted face',
  /Instrument Serif|JetBrains Mono/.test(fontState.projectTitle || ''),
  fontState.projectTitle,
);
check(
  'the terminal keeps the mono face',
  /JetBrains Mono/.test(fontState.mono || ''),
  fontState.mono,
);

// The old broken stacks must be gone entirely.
check(
  'no Comic Sans fallback remains in the hand stack',
  !/Comic Sans/.test(fontState.deskTitle || ''),
  fontState.deskTitle,
);

/* ---------------- Scroll reveals ---------------- */

const revealState = await page.evaluate(() => ({
  marked: document.querySelectorAll('[data-reveal]').length,
  shown: document.querySelectorAll('[data-reveal].is-revealed').length,
}));
check('reveal targets are marked', revealState.marked > 8, `${revealState.marked} marked`);
check(
  'above-the-fold elements are revealed immediately',
  revealState.shown > 0,
  `${revealState.shown} shown of ${revealState.marked}`,
);

// Scroll through the page in steps so every section passes through the
// viewport, then confirm everything has revealed.
await page.evaluate(async () => {
  const step = 300;
  for (let y = 0; y < document.body.scrollHeight; y += step) {
    window.scrollTo(0, y);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
});
await page.waitForTimeout(800);

const afterScroll = await page.evaluate(() => {
  const all = [...document.querySelectorAll('[data-reveal]')];
  return {
    total: all.length,
    shown: all.filter((n) => n.classList.contains('is-revealed')).length,
    visible: all.filter((n) => getComputedStyle(n).opacity === '1').length,
  };
});
check(
  'every reveal target is shown after scrolling',
  afterScroll.shown === afterScroll.total,
  `${afterScroll.shown}/${afterScroll.total}`,
);
check(
  'every reveal target ends fully opaque',
  afterScroll.visible === afterScroll.total,
  `${afterScroll.visible}/${afterScroll.total}`,
);

/* ---------------- Hero parallax ---------------- */

await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(200);
const parallaxBefore = await page.evaluate(
  () => getComputedStyle(document.querySelector('[data-parallax]')).getPropertyValue('--parallax-y').trim(),
);

await page.evaluate(() => window.scrollTo(0, 600));
await page.waitForTimeout(400);
const parallaxAfter = await page.evaluate(
  () => getComputedStyle(document.querySelector('[data-parallax]')).getPropertyValue('--parallax-y').trim(),
);

check('parallax layer exists', parallaxBefore !== undefined && parallaxBefore !== null);
check(
  'parallax offset changes with scroll',
  parallaxBefore !== parallaxAfter,
  `${parallaxBefore} -> ${parallaxAfter}`,
);
check(
  'parallax offset is a real pixel value',
  /-?\d+(\.\d+)?px/.test(parallaxAfter),
  parallaxAfter,
);

// The orbit drift must be turning.
const driftA = await page.evaluate(() =>
  document.querySelector('[data-drift]')?.style.getPropertyValue('--drift-angle'),
);
await page.waitForTimeout(400);
const driftB = await page.evaluate(() =>
  document.querySelector('[data-drift]')?.style.getPropertyValue('--drift-angle'),
);
check('the orbit drifts over time', driftA !== driftB, `${driftA} -> ${driftB}`);

await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(200);

/* ---------------- Terminal boot sequence ---------------- */

// Reload so the boot runs from a clean state.
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });

// The terminal must be booting, not instantly ready. Poll for the booting
// state so the check does not depend on how fast the page loaded.
const earlyState = await page
  .waitForFunction(
    () => {
      const out = document.getElementById('terminal-output');
      if (!out || out.dataset.booting !== 'true') return false;
      return {
        booted: out.dataset.booted,
        booting: out.dataset.booting,
        disabled: document.getElementById('terminal-input')?.disabled,
        lines: out.children.length,
      };
    },
    null,
    { timeout: 8000 },
  )
  .then((handle) => handle.jsonValue())
  .catch(() => null);

check(
  'terminal starts in the booting state',
  earlyState && earlyState.booting === 'true',
  JSON.stringify(earlyState),
);
check(
  'the input is locked while booting',
  earlyState && earlyState.disabled === true,
  JSON.stringify(earlyState),
);

// Wait for the boot to finish.
await page.waitForFunction(
  () => document.getElementById('terminal-output')?.dataset.booted === 'true',
  null,
  { timeout: 15000 },
);

const booted = await page.evaluate(() => ({
  lines: document.getElementById('terminal-output').children.length,
  text: document.getElementById('terminal-output').innerText,
  disabled: document.getElementById('terminal-input').disabled,
  focus: document.activeElement?.id,
}));
check('the boot prints several lines', booted.lines >= 5, `${booted.lines} lines`);
check(
  'the boot reports the mounts',
  booted.text.includes('mounting') && booted.text.includes('ok'),
  booted.text.slice(0, 140),
);
check(
  'the boot reaches a ready state',
  booted.text.includes('ready.'),
  booted.text.slice(-80),
);
check('the input unlocks after booting', booted.disabled === false);
check('the input is focused after booting', booted.focus === 'terminal-input', booted.focus);

// The boot must not break normal terminal use.
await page.fill('#terminal-input', 'help');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
const helpText = await page.locator('#terminal-output').innerText();
check('the terminal still runs commands after booting', helpText.includes('whoami'), helpText.slice(0, 100));

// A skip must jump straight to a usable prompt.
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
// Interrupt the boot as early as possible, the way an impatient visitor
// would. Waiting for the boot to finish first would prove nothing.
await page.waitForFunction(
  () =>
    document.getElementById('terminal-output')?.dataset.booting === 'true' &&
    document.getElementById('terminal-output').children.length < 4,
  null,
  { timeout: 8000 },
);
await page.evaluate(() => {
  document
    .getElementById('terminal-input')
    .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
});
await page.waitForTimeout(250);
const skipped = await page.evaluate(() => ({
  booted: document.getElementById('terminal-output')?.dataset.booted,
  disabled: document.getElementById('terminal-input')?.disabled,
  lines: document.getElementById('terminal-output')?.children.length,
}));
check(
  'clicking the terminal skips the boot',
  skipped.booted === 'cancelled' && skipped.disabled === false,
  JSON.stringify(skipped),
);
check(
  'the skipped boot leaves no half-typed lines',
  skipped.lines === 0,
  JSON.stringify(skipped),
);

await page.fill('#terminal-input', 'whoami');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
const skippedText = await page.locator('#terminal-output').innerText();
check(
  'the terminal works after skipping the boot',
  skippedText.includes('Software Engineer II'),
  skippedText.slice(0, 120),
);

/* ---------------- Reduced motion ---------------- */

const reducedContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const reduced = await reducedContext.newPage();
await reduced.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await reduced.waitForTimeout(600);

const reducedState = await reduced.evaluate(() => {
  const all = [...document.querySelectorAll('[data-reveal]')];
  return {
    hidden: all.filter((n) => getComputedStyle(n).opacity !== '1').length,
    bootText: document.getElementById('terminal-output')?.innerText || '',
    inputDisabled: document.getElementById('terminal-input')?.disabled,
  };
});
check(
  'reduced motion shows everything at once',
  reducedState.hidden === 0,
  `${reducedState.hidden} still hidden`,
);
check(
  'reduced motion still prints the boot lines',
  reducedState.bootText.includes('ready.'),
  reducedState.bootText.slice(-60),
);
check('reduced motion leaves the input usable', reducedState.inputDisabled === false);

await reducedContext.close();

/* ---------------- Bangla face in the Jarvis panel ---------------- */

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.click('#ask-jarvis');
await page.waitForTimeout(300);
await page.fill('#jarvis-input', 'কোথায় পড়েছে?');
await page.click('.jarvis__send');
await page.waitForTimeout(600);

const bangla = await page.evaluate(() => {
  const message = document.querySelector('#jarvis-log .jarvis__message--bot[lang="bn"]');
  if (!message) return { found: false };
  const style = getComputedStyle(message);
  return {
    found: true,
    font: style.fontFamily,
    text: message.textContent.slice(0, 40),
  };
});
check('the Bangla reply renders', bangla.found, JSON.stringify(bangla));
check(
  'the Bangla reply uses Hind Siliguri',
  /Hind Siliguri/.test(bangla.font || ''),
  bangla.font,
);

const banglaFontLoaded = await page.evaluate(() =>
  [...document.fonts].some((f) => f.family.includes('Hind Siliguri') && f.status === 'loaded'),
);
check('Hind Siliguri loads when Bangla is rendered', banglaFontLoaded);

await page.keyboard.press('Escape');
await page.waitForTimeout(200);

/* ---------------- Console cleanliness ---------------- */

check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));

await context.close();
await browser.close();

console.log(`\n${results.length - failures}/${results.length} checks passed`);
if (failures) {
  console.log('\nFailures:');
  for (const r of results.filter((x) => !x.ok)) console.log(` - ${r.name} ${r.detail}`);
  process.exit(1);
}
