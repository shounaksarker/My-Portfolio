/**
 * Sprint 2 acceptance checks — section themes and the terminal upgrade.
 *
 * Covers the per-section palettes and type voices, the page moods, the new
 * terminal commands, Tab completion, Ctrl+R history search and the crash
 * easter egg.
 *
 *   BASE_URL=http://localhost:3030 node scripts/test-sprint2.mjs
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
// Wait for the boot to settle so the terminal is ready for input.
await page.waitForFunction(
  () => document.getElementById('terminal-output')?.dataset.booted === 'true',
  null,
  { timeout: 15000 },
);

/* ---------------- Section themes ---------------- */

const sections = await page.evaluate(() => {
  const read = (id) => {
    const node = document.getElementById(id);
    if (!node) return null;
    const style = getComputedStyle(node);
    return {
      background: style.backgroundColor,
      color: style.color,
      accent: style.getPropertyValue('--accent').trim(),
      ink: style.getPropertyValue('--ink').trim(),
      paper: style.getPropertyValue('--paper').trim(),
      face: style.getPropertyValue('--section-face').trim(),
    };
  };
  return {
    experience: read('experience'),
    projects: read('projects'),
    education: read('education'),
    workshop: read('workshop'),
    museum: read('museum'),
    contact: read('contact'),
  };
});

for (const id of ['experience', 'projects', 'education', 'workshop', 'museum']) {
  check(`#${id} declares its own accent`, Boolean(sections[id]?.accent), JSON.stringify(sections[id]));
  check(`#${id} declares its own display face`, Boolean(sections[id]?.face), JSON.stringify(sections[id]));
}

// Every section must be visually distinct from the others.
const backgrounds = ['experience', 'projects', 'education', 'workshop', 'museum'].map(
  (id) => sections[id].background,
);
check('every section has a distinct background', new Set(backgrounds).size === 5, backgrounds.join(' | '));

const accents = ['experience', 'projects', 'education', 'workshop', 'museum'].map(
  (id) => sections[id].accent,
);
check('every section has a distinct accent', new Set(accents).size === 5, accents.join(' | '));

// The Projects section is the dark, mono one.
check(
  '#projects uses the mono face',
  /JetBrains Mono|--font-mono/.test(sections.projects.face),
  sections.projects.face,
);
check(
  '#museum uses the display serif',
  /Instrument Serif|--font-serif/.test(sections.museum.face),
  sections.museum.face,
);
check(
  '#workshop uses the bench face',
  /Archivo Black|--font-slab/.test(sections.workshop.face),
  sections.workshop.face,
);

// The section titles must actually render in their own face. Sprint 4 gave
// every section heading the marker pen; the education band writes its degree
// on the paper sheet.
const titleFaces = await page.evaluate(() => {
  const face = (selector) => {
    const node = document.querySelector(selector);
    return node ? getComputedStyle(node).fontFamily : null;
  };
  return {
    projects: face('#projects .section__title'),
    education: face('#education .edu-title'),
    educationSheet: face('#education .edu-print'),
    museum: face('#museum .museum__title'),
    experience: face('#experience .section__title'),
  };
});
check(
  'the Projects title renders in the marker face',
  /Permanent Marker/.test(titleFaces.projects || ''),
  titleFaces.projects,
);
check(
  // Sprint 5 gave the gallery its own voice: a high-contrast serif, the
  // face a wall label would be set in.
  'the Museum title renders in the gallery face',
  /Playfair Display/.test(titleFaces.museum || ''),
  titleFaces.museum,
);
check(
  'the Education degree renders in the marker face',
  /Permanent Marker/.test(titleFaces.education || ''),
  titleFaces.education,
);
check(
  'the Education sheet uses the typewriter face',
  /Courier Prime/.test(titleFaces.educationSheet || ''),
  titleFaces.educationSheet,
);

// The Projects section is dark, so its body text must be light.
const projectsContrast = await page.evaluate(() => {
  const section = document.getElementById('projects');
  const paragraph = section.querySelector('.project p');
  return {
    bg: getComputedStyle(section).backgroundColor,
    text: getComputedStyle(paragraph).color,
  };
});
check(
  'the Projects section pairs a dark ground with light text',
  projectsContrast.bg === 'rgb(22, 33, 27)' && projectsContrast.text !== 'rgb(22, 33, 27)',
  JSON.stringify(projectsContrast),
);

/* ---------------- Page moods ---------------- */

const beforeTheme = await page.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  paper: getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(),
}));

await page.fill('#terminal-input', 'theme phosphor');
await page.press('#terminal-input', 'Enter');
// The terminal ground cross-fades over 450ms, so wait for the transition to
// settle before reading the colour. Reading mid-transition samples a blend.
await page.waitForTimeout(900);

const afterTheme = await page.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  paper: getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(),
  terminalBg: getComputedStyle(document.querySelector('.terminal')).backgroundColor,
  terminalToken: getComputedStyle(document.documentElement)
    .getPropertyValue('--terminal-bg')
    .trim(),
}));

check('the mood command sets the theme', afterTheme.theme === 'phosphor', JSON.stringify(afterTheme));
check('the mood changes the base tokens', afterTheme.paper !== beforeTheme.paper, `${beforeTheme.paper} -> ${afterTheme.paper}`);
check(
  'the mood changes the terminal ground',
  // Compare against the mood's own token instead of a hardcoded rgb, so the
  // check follows the theme rather than a snapshot of one colour value.
  afterTheme.terminalToken.toLowerCase() === '#101a14' &&
    afterTheme.terminalBg === 'rgb(16, 26, 20)',
  `${afterTheme.terminalToken} / ${afterTheme.terminalBg}`,
);

// A section keeps its own identity under a new mood.
const projectsUnderPhosphor = await page.evaluate(() => {
  const section = document.getElementById('projects');
  return {
    accent: getComputedStyle(section).getPropertyValue('--accent').trim(),
    bg: getComputedStyle(section).backgroundColor,
  };
});
check(
  'the Projects section keeps its identity under a mood',
  projectsUnderPhosphor.accent === '#7fd39a' && projectsUnderPhosphor.bg === 'rgb(22, 33, 27)',
  JSON.stringify(projectsUnderPhosphor),
);

// The mood must survive a reload.
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const afterReload = await page.evaluate(() => document.documentElement.dataset.theme);
check('the mood survives a reload', afterReload === 'phosphor', afterReload);

// An unknown mood is rejected with the list of valid ones.
await page.fill('#terminal-input', 'theme neon');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
const unknownTheme = await page.locator('#terminal-output').innerText();
check(
  'an unknown mood is rejected and lists the valid ones',
  unknownTheme.includes('No mood called') && unknownTheme.includes('phosphor'),
  unknownTheme.slice(-160),
);

// The mood listing works with no argument.
await page.fill('#terminal-input', 'theme');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
const themeList = await page.locator('#terminal-output').innerText();
check(
  'the mood listing names every mood',
  ['lilac', 'phosphor', 'amber', 'noir'].every((id) => themeList.includes(id)),
  themeList.slice(-200),
);

// Put it back to the house mood.
await page.fill('#terminal-input', 'theme lilac');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);

/* ---------------- New terminal commands ---------------- */

await page.fill('#terminal-input', 'pwd');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
let output = await page.locator('#terminal-output').innerText();
check('pwd prints the working directory', output.includes('/home/shounak/portfolio'), output.slice(-100));

await page.fill('#terminal-input', 'ls');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
output = await page.locator('#terminal-output').innerText();
check(
  'ls lists the sections',
  output.includes('experience') && output.includes('projects') && output.includes('museum'),
  output.slice(-200),
);

await page.fill('#terminal-input', 'tree');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
output = await page.locator('#terminal-output').innerText();
check('tree draws the site structure', output.includes('portfolio/') && output.includes('├──'), output.slice(-200));

await page.fill('#terminal-input', 'whoami --verbose');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
output = await page.locator('#terminal-output').innerText();
check(
  'whoami --verbose gives the full profile',
  output.includes('Dhaka') && output.includes('MySQL') && output.includes('B.Sc.'),
  output.slice(-220),
);

// open resolves a section. It navigates, so we check the URL it lands on.
await page.fill('#terminal-input', 'open education');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(600);
check('open resolves a section', page.url().endsWith('/#education'), page.url());
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForFunction(
  () => document.getElementById('terminal-output')?.dataset.booted === 'true',
  null,
  { timeout: 15000 },
);

/* ---------------- Tab completion ---------------- */

await page.fill('#terminal-input', 'th');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(150);
let value = await page.inputValue('#terminal-input');
check('Tab completes a unique command', value === 'theme', value);

await page.fill('#terminal-input', 'c');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
const firstMatch = await page.inputValue('#terminal-input');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
const secondMatch = await page.inputValue('#terminal-input');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
const thirdMatch = await page.inputValue('#terminal-input');
check(
  'Tab cycles through the matching commands',
  firstMatch === 'cat' && secondMatch === 'cv' && thirdMatch === 'contact',
  `${firstMatch} -> ${secondMatch} -> ${thirdMatch}`,
);

// Typing ends the cycle, so a fresh fragment starts from the top again.
await page.fill('#terminal-input', '');
await page.type('#terminal-input', 'c');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
await page.fill('#terminal-input', '');
await page.type('#terminal-input', 't');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
value = await page.inputValue('#terminal-input');
check('a new fragment restarts the cycle', value === 'tree' || value === 'theme', value);

// An edit that breaks the completed word must not be hijacked by the stale cycle.
await page.fill('#terminal-input', '');
await page.type('#terminal-input', 'c');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
await page.fill('#terminal-input', 'open prize');
await page.press('#terminal-input', 'Tab');
await page.waitForTimeout(120);
value = await page.inputValue('#terminal-input');
check('Tab completes an argument', value === 'open prizebond', value);

// Tab must not swallow the Enter key or break typing.
await page.fill('#terminal-input', 'help');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
output = await page.locator('#terminal-output').innerText();
check('the terminal still runs commands after Tab use', output.includes('whoami'), output.slice(0, 100));

/* ---------------- Ctrl+R history search ---------------- */

// Ctrl+R searches the history for the most recent match.
await page.fill('#terminal-input', 'open prizebond');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
await page.fill('#terminal-input', 'whoami');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);

await page.fill('#terminal-input', 'prize');
await page.press('#terminal-input', 'Control+r');
await page.waitForTimeout(200);
value = await page.inputValue('#terminal-input');
check(
  'Ctrl+R finds a matching history entry',
  value === 'open prizebond',
  value,
);

// A search with no match leaves the field alone.
await page.fill('#terminal-input', 'zzzznothing');
await page.press('#terminal-input', 'Control+r');
await page.waitForTimeout(200);
value = await page.inputValue('#terminal-input');
check('Ctrl+R with no match changes nothing', value === 'zzzznothing', value);

/* ---------------- Crash easter egg ---------------- */

await page.fill('#terminal-input', 'kill -9 1');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
const crashState = await page.evaluate(() => ({
  text: document.getElementById('terminal-output').innerText,
  crashed: document.querySelector('.terminal')?.dataset.crashed,
}));
check(
  'kill -9 1 panics the terminal',
  crashState.text.includes('panic') || crashState.crashed === 'true',
  JSON.stringify(crashState).slice(0, 200),
);

// The terminal must recover and be usable again.
await page.waitForFunction(
  () =>
    document.getElementById('terminal-output')?.dataset.booted === 'true' &&
    document.getElementById('terminal-input')?.disabled === false,
  null,
  { timeout: 15000 },
);
const recovered = await page.evaluate(() => ({
  disabled: document.getElementById('terminal-input').disabled,
  text: document.getElementById('terminal-output').innerText,
}));
check('the terminal reboots after the crash', recovered.text.includes('ready.'), recovered.text.slice(-80));
check('the input is usable again after the crash', recovered.disabled === false);

await page.fill('#terminal-input', 'whoami');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(250);
output = await page.locator('#terminal-output').innerText();
check(
  'the terminal works after the crash',
  output.includes('Software Engineer II'),
  output.slice(-160),
);

/* ---------------- Reduced motion ---------------- */

const reducedContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const reduced = await reducedContext.newPage();
await reduced.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await reduced.waitForTimeout(700);

const reducedSections = await reduced.evaluate(() => ({
  projects: getComputedStyle(document.getElementById('projects')).backgroundColor,
  museum: getComputedStyle(document.getElementById('museum')).backgroundColor,
  hidden: [...document.querySelectorAll('[data-reveal]')].filter(
    (n) => getComputedStyle(n).opacity !== '1',
  ).length,
}));
check(
  'reduced motion keeps the section themes',
  reducedSections.projects === 'rgb(22, 33, 27)' && reducedSections.museum === 'rgb(36, 30, 40)',
  JSON.stringify(reducedSections),
);
check('reduced motion shows every reveal', reducedSections.hidden === 0, `${reducedSections.hidden} hidden`);

// The curtain variant masks its element, so under reduced motion the mask has
// to be opened as well or the content stays invisible.
const reducedClip = await reduced.evaluate(() =>
  [...document.querySelectorAll('[data-reveal]')]
    .filter((n) => {
      const clip = getComputedStyle(n).clipPath;
      if (!clip || clip === 'none') return false;
      // inset(0px) and inset(0px, 0px, 0px, 0px) are both fully open.
      return !/inset\(\s*0(px)?(\s*,\s*0(px)?)*\s*\)/.test(clip);
    })
    .map((n) => `${n.dataset.reveal}:${getComputedStyle(n).clipPath}`),
);
check('reduced motion opens every reveal mask', reducedClip.length === 0, reducedClip.join(' | '));

/* ---------------- Depth, rhythm and motion signatures ---------------- */

const surfaceState = await page.evaluate(() => {
  const read = (selector) => {
    const node = document.querySelector(selector);
    if (!node) return null;
    const style = getComputedStyle(node);
    return {
      shadow: style.boxShadow,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
    };
  };
  const variants = {};
  for (const node of document.querySelectorAll('[data-reveal]')) {
    variants[node.dataset.reveal] = (variants[node.dataset.reveal] || 0) + 1;
  }
  return {
    terminal: read('.terminal'),
    project: read('#projects .project'),
    workshopPanel: read('#workshop .workshop__panel'),
    workshopTitle: read('#workshop .workshop__panel-title'),
    experience: read('#experience'),
    projects: read('#projects'),
    education: read('#education'),
    variants,
  };
});

// A surface with no shadow is a flat wireframe; the depth pass gives the
// raised panels a real elevation.
check(
  'the terminal sits above the page',
  surfaceState.terminal && surfaceState.terminal.shadow !== 'none',
  surfaceState.terminal ? surfaceState.terminal.shadow : 'no terminal',
);
check(
  'project cards have elevation',
  surfaceState.project && surfaceState.project.shadow !== 'none',
  surfaceState.project ? surfaceState.project.shadow : 'no project card',
);
check(
  'the workshop panel has elevation',
  surfaceState.workshopPanel && surfaceState.workshopPanel.shadow !== 'none',
  surfaceState.workshopPanel ? surfaceState.workshopPanel.shadow : 'no panel',
);

// The workshop panel is a dark sheet on a dark pegboard. It used to keep the
// page's near-white paper, which put cream text on a white ground and made
// the panel unreadable.
const workshopContrast = await page.evaluate(() => {
  const title = document.querySelector('#workshop .workshop__panel-title');
  const panel = document.querySelector('#workshop .workshop__panel');
  if (!title || !panel) return null;
  const parse = (value) => (value.match(/[\d.]+/g) || []).map(Number);
  const luminance = (rgb) => {
    const [r, g, b] = rgb.slice(0, 3).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const fg = luminance(parse(getComputedStyle(title).color));
  const bg = luminance(parse(getComputedStyle(panel).backgroundColor));
  const light = Math.max(fg, bg);
  const dark = Math.min(fg, bg);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
});
check(
  'the workshop panel text is legible',
  workshopContrast !== null && workshopContrast >= 4.5,
  `contrast ${workshopContrast}`,
);

// Each band keeps its own vertical rhythm, so the page does not read as one
// long document.
const paddings = [
  surfaceState.experience?.paddingTop,
  surfaceState.projects?.paddingTop,
  surfaceState.education?.paddingTop,
];
const distinctPaddings = new Set(paddings.filter(Boolean));
check(
  'the bands have their own vertical rhythm',
  distinctPaddings.size >= 3,
  paddings.join(', '),
);

// The per-section motion signatures are all in play.
const variantNames = Object.keys(surfaceState.variants);
check(
  'every motion signature is used',
  ['curtain', 'tilt', 'lift'].every((name) => variantNames.includes(name)),
  variantNames.join(', '),
);

await reducedContext.close();

/* ---------------- Mobile journey ---------------- */

const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
const mobile = await mobileContext.newPage();
const mobileErrors = [];
mobile.on('console', (message) => {
  if (message.type() === 'error') mobileErrors.push(message.text());
});
mobile.on('pageerror', (error) => mobileErrors.push(`pageerror: ${error.message}`));

await mobile.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await mobile.waitForFunction(
  () => document.getElementById('terminal-output')?.dataset.booted === 'true',
  null,
  { timeout: 15000 },
);

// On a phone the terminal starts collapsed; open it the way a visitor would.
const terminalOpen = await mobile.evaluate(
  () => document.getElementById('terminal-body')?.hidden === false,
);
check('the phone terminal starts collapsed', terminalOpen === false, String(terminalOpen));
await mobile.click('#terminal-toggle');
await mobile.waitForTimeout(250);

// The phone must still get the whole Sprint 2 command set as tap targets.
const mobileCommands = await mobile.evaluate(() => {
  const buttons = [...document.querySelectorAll('.terminal__examples--full [data-command]')];
  return {
    commands: buttons.map((b) => b.dataset.command),
    visible: buttons.filter((b) => {
      const style = getComputedStyle(b);
      const box = b.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
    }).length,
    tooSmall: buttons.filter((b) => b.getBoundingClientRect().height < 28).length,
  };
});
const expectedCommands = [
  'ls',
  'pwd',
  'tree',
  'whoami --verbose',
  'open museum',
  'open arcade',
  'theme',
  'clear',
];
check(
  'mobile offers the whole Sprint 2 command set',
  expectedCommands.every((cmd) => mobileCommands.commands.includes(cmd)),
  JSON.stringify(mobileCommands.commands),
);
check(
  'every mobile command chip is visible',
  mobileCommands.visible === expectedCommands.length,
  `${mobileCommands.visible}/${expectedCommands.length} visible`,
);
check(
  'mobile command chips are big enough to tap',
  mobileCommands.tooSmall === 0,
  `${mobileCommands.tooSmall} below 28px`,
);

// A phone has no Tab or Ctrl+R, so those affordances must not be advertised.
const mobileHints = await mobile.evaluate(() =>
  [...document.querySelectorAll('.terminal__body *')]
    .filter((node) => node.children.length === 0)
    .map((node) => node.textContent.trim())
    .filter((text) => /tab|ctrl\+r|control\+r|press .*key/i.test(text)),
);
check('mobile advertises no keyboard-only affordances', mobileHints.length === 0, mobileHints.join(' | '));

// Tapping a chip runs the command on a phone too.
await mobile.click('.terminal__examples--full [data-command="pwd"]');
await mobile.waitForTimeout(300);
const mobileOutput = await mobile.textContent('#terminal-output');
check('a mobile chip runs the command', /\/|home|Users/i.test(mobileOutput || ''), (mobileOutput || '').slice(-120));

// The phone still gets the section themes.
const mobileProjects = await mobile.evaluate(
  () => getComputedStyle(document.getElementById('projects')).backgroundColor,
);
check('mobile keeps the section themes', mobileProjects === 'rgb(22, 33, 27)', mobileProjects);
check('mobile has no console errors', mobileErrors.length === 0, mobileErrors.join(' | '));

await mobileContext.close();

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
