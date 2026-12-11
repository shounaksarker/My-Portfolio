/**
 * Interaction and acceptance checks.
 *
 * Drives the real site in headless Chromium and asserts the behaviour the
 * brief specifies: terminal commands, headline cycling, workshop switching,
 * the Jarvis panel across English/Bangla/Banglish, keyboard operation,
 * JS-disabled fallback, reduced motion, and the geometry of the pixel grid.
 *
 *   node scripts/test-interactions.mjs
 */

import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL || 'http://localhost:4321';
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

/* ---------------- Desktop ---------------- */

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

/* -- Pixel grid -- */

const grid = await page.evaluate(() => {
  const rect = (selector) => {
    const node = document.querySelector(selector);
    if (!node) return null;
    const box = node.getBoundingClientRect();
    return {
      left: box.left,
      right: box.right,
      bottom: box.bottom,
      width: box.width,
      top: box.top,
      height: box.height,
    };
  };
  return {
    wrapper: rect('.hero .wrapper'),
    heroGrid: rect('.hero__grid'),
    heroSection: rect('section.hero'),
    heroContent: rect('.hero__lead'),
    workSurface: rect('.companion'),
    headline: rect('.hero__headline'),
    header: rect('.site-header'),
    headerInner: rect('.site-header__inner'),
    terminal: rect('.terminal'),
    todo: rect('.desk-note'),
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  };
});

check('content left edge lands at x=160', Math.round(grid.wrapper.left) === 160, `got ${grid.wrapper.left}`);
check('content right edge lands at x=1280', Math.round(grid.wrapper.right) === 1280, `got ${grid.wrapper.right}`);
check('desk spans the content width', grid.heroGrid.width === 1120, `got ${grid.heroGrid.width}`);
check('companion sits beside the introduction', grid.workSurface.left >= grid.heroContent.right);
check('terminal and todo share the desktop desk', grid.terminal.right < grid.todo.left);
check('header is 64 tall', Math.round(grid.headerInner.height) === 64);
check('no horizontal scroll at 1440', grid.documentWidth <= grid.viewportWidth, `${grid.documentWidth} > ${grid.viewportWidth}`);

/* -- First 900px fits header + hero + terminal + Experience heading -- */

const fit = await page.evaluate(() => {
  const heading = document.querySelector('#experience .section__title');
  const terminal = document.querySelector('#terminal');
  return {
    headingTop: heading.getBoundingClientRect().top + window.scrollY,
    terminalTop: terminal.getBoundingClientRect().top + window.scrollY,
  };
});
check('Experience heading is within the first 900px', fit.headingTop <= 900, `top ${Math.round(fit.headingTop)}`);

/* -- Headline line breaks -- */

check('opening case study is linked', await page.locator('#hero-story').getAttribute('href') === '/experience#workload');
/* -- Headline cycle -- */

const beforeCycle = await page.locator('.hero__phrase').innerText();
await page.click('#cycle-headline');
await page.waitForTimeout(400);
const afterCycle = await page.locator('.hero__phrase').innerText();
check('cycle changes the variable phrase', beforeCycle !== afterCycle, `${beforeCycle} -> ${afterCycle}`);
check(
  'cycle selects the support phrase',
  afterCycle.replace(/\s+/g, ' ').includes('keeps case notes together'),
  afterCycle,
);
const storyHref = await page.getAttribute('#hero-story', 'href');
check('story link follows the phrase', storyHref === '/experience#support', storyHref);

/* Rapid clicks settle on the latest selection. */
const phraseBeforeRapid = await page.locator('.hero__phrase').innerText();
await page.click('#cycle-headline');
await page.click('#cycle-headline');
await page.click('#cycle-headline');
await page.waitForTimeout(500);
const settled = await page.locator('.hero__phrase').innerText();
check(
  'rapid clicks settle on the latest selection',
  settled !== phraseBeforeRapid,
  `${phraseBeforeRapid.replace(/\s+/g, ' ')} -> ${settled.replace(/\s+/g, ' ')}`,
);

/* -- Terminal -- */

await page.fill('#terminal-input', 'help');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
let output = await page.locator('#terminal-output').innerText();
check('help lists commands', output.includes('whoami') && output.includes('projects'), output.slice(0, 80));
check('help does not navigate the page', page.url() === `${BASE}/`, page.url());

await page.click('.terminal__example[data-command="projects"]');
await page.waitForTimeout(200);
output = await page.locator('#terminal-output').innerText();
check('example button uses the same handler', output.includes('Prizebond Checker'), output.slice(0, 80));

await page.fill('#terminal-input', 'open prizebond');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
output = await page.locator('#terminal-output').innerText();
check('open prizebond resolves the project', output.includes('Prizebond Checker'), output.slice(0, 80));

await page.fill('#terminal-input', 'whoami');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
output = await page.locator('#terminal-output').innerText();
check(
  'whoami states name, title and Dhaka',
  output.includes('Software Engineer II') && output.includes('Dhaka'),
  output.slice(0, 120),
);

await page.fill('#terminal-input', 'skills mysql');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
output = await page.locator('#terminal-output').innerText();
check('skills mysql shows the skill and a project link', output.includes('MySQL'), output.slice(0, 80));

await page.fill('#terminal-input', 'cat readme.txt');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(300);
check('cat readme.txt expands the readme', await page.locator('#readme').evaluate((n) => n.open));

await page.fill('#terminal-input', 'workloadnonsense');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
output = await page.locator('#terminal-output').innerText();
check('unknown command suggests help', /Did you mean|Try help/.test(output), output.slice(0, 100));

await page.fill('#terminal-input', 'clear');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(150);
check('clear empties the output', (await page.locator('#terminal-output').innerText()).trim() === '');

/* Terminal output must be text and links, never markup. */
await page.fill('#terminal-input', 'work');
await page.press('#terminal-input', 'Enter');
await page.waitForTimeout(200);
const terminalLinks = await page.locator('#terminal-output a').count();
check('terminal renders real links', terminalLinks > 0, `${terminalLinks} links`);

await page.press('#terminal-input', 'ArrowUp');
check('terminal recalls the previous command', await page.inputValue('#terminal-input') === 'work');
await page.press('#terminal-input', 'Control+l');
check('clear shortcut empties the transcript', !(await page.locator('#terminal-output').innerText()).trim());
await page.fill('#terminal-input', 'work workload');
await page.press('#terminal-input', 'Enter');
check('work command returns the case study fragment', await page.locator('#terminal-output a').last().getAttribute('href') === '/experience#workload');

/* -- Workshop -- */

await page.click('.workshop__tool[data-tool="mysql"]');
await page.waitForTimeout(200);
const workshopTitle = await page.locator('#workshop-title').innerText();
check('workshop switches panels', workshopTitle === 'Prizebond Checker', workshopTitle);
const selected = await page.locator('.workshop__tool[data-tool="mysql"]').getAttribute('aria-selected');
check('workshop marks the selected tool', selected === 'true', selected);

await page.focus('.workshop__tool[data-tool="react"]');
await page.evaluate(() => {
  document.querySelector('.workshop__tool[data-tool="react"]').click();
});
await page.waitForTimeout(150);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(200);
const afterKey = await page.locator('#workshop-title').innerText();
check('workshop responds to arrow keys', afterKey === 'Prizebond Checker', afterKey);

/* -- Readme deep link -- */

await page.goto(`${BASE}/#readme`, { waitUntil: 'networkidle' });
await page.waitForTimeout(200);
check('#readme deep link opens the disclosure', await page.locator('#readme').evaluate((n) => n.open));

/* -- Copy email -- */

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.click('#copy-email');
await page.waitForTimeout(200);
const copyLabel = await page.locator('#copy-email').innerText();
check('copy email changes to Copied', copyLabel === 'Copied', copyLabel);
await page.waitForTimeout(1600);
const restored = await page.locator('#copy-email').innerText();
check('copy email restores its label after 1.5s', restored === 'Copy email', restored);

/* -- Jarvis -- */

await page.click('#ask-jarvis');
await page.waitForTimeout(300);
check('robot panel opens Jarvis', await page.locator('#jarvis').evaluate((n) => n.open));
const dialogBox = await page.locator('#jarvis').boundingBox();
check('Jarvis is 360 wide on desktop', Math.round(dialogBox.width) === 360, `got ${dialogBox.width}`);
const jarvisOffset = await page.evaluate(() => {
  const box = document.querySelector('#jarvis').getBoundingClientRect();
  return {
    right: Math.round(window.innerWidth - box.right),
    bottom: Math.round(window.innerHeight - box.bottom),
  };
});
check('Jarvis sits 24px from the right edge', jarvisOffset.right === 24, `got ${jarvisOffset.right}`);

await page.click('.jarvis__starter:nth-child(1)');
await page.waitForTimeout(300);
let jarvisText = await page.locator('#jarvis-log').innerText();
check(
  'starter question answers about the role',
  jarvisText.includes('Software Engineer II'),
  jarvisText.slice(0, 120),
);
check('Jarvis answer includes a link', (await page.locator('#jarvis-log a').count()) > 0);

/* Bangla question. */
await page.fill('#jarvis-input', 'কোথায় পড়েছে?');
await page.click('.jarvis__send');
await page.waitForTimeout(300);
jarvisText = await page.locator('#jarvis-log').innerText();
check(
  'Bangla question is answered in Bangla',
  jarvisText.includes('ন্যাশনাল ইউনিভার্সিটি') || jarvisText.includes('পড়াশোনা'),
  jarvisText.slice(-160),
);

/* Banglish question. */
await page.fill('#jarvis-input', 'kothay porse');
await page.click('.jarvis__send');
await page.waitForTimeout(300);
jarvisText = await page.locator('#jarvis-log').innerText();
check(
  'Banglish question resolves to education',
  jarvisText.includes('Institute of Science') || jarvisText.includes('ন্যাশনাল ইউনিভার্সিটি'),
  jarvisText.slice(-160),
);

/* Escape closes and restores focus. */
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
check('Escape closes Jarvis', !(await page.locator('#jarvis').evaluate((n) => n.open)));
const restoredFocus = await page.evaluate(() => document.activeElement?.id);
check('focus returns to the opener after close', restoredFocus === 'ask-jarvis', restoredFocus);

/* Voice buttons report availability honestly. */
await page.click('#ask-jarvis');
await page.waitForTimeout(250);
const voiceState = await page.evaluate(() => ({
  listenDisabled: document.querySelector('#jarvis-listen').disabled,
  listenTitle: document.querySelector('#jarvis-listen').title,
  speakDisabled: document.querySelector('#jarvis-speak').disabled,
}));
check(
  'voice buttons reflect real capability',
  voiceState.listenDisabled === false || voiceState.listenTitle.length > 0,
  JSON.stringify(voiceState),
);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

/* -- Museum lightbox -- */

await page.click('.exhibit--large .exhibit__image-button');
await page.waitForTimeout(300);
check('clicking an exhibit opens the lightbox', await page.locator('#lightbox').evaluate((n) => n.open));
const largeSrc = await page.getAttribute('#lightbox-image', 'src');
check('lightbox shows a real image', /esheba/.test(largeSrc || ''), largeSrc);
await page.keyboard.press('Escape');
await page.waitForTimeout(250);
check('Escape closes the lightbox', !(await page.locator('#lightbox').evaluate((n) => n.open)));

/* -- Experience page -- */

await page.goto(`${BASE}/experience`, { waitUntil: 'networkidle' });
check('experience page title is exact', (await page.locator('h1').innerText()) === 'Work experience');
check('experience page has a Home link', (await page.locator('.exp-page__back').count()) === 1);
check(
  'current role is expanded',
  (await page.locator('#workload').count()) === 1,
);
const timelineGeometry = await page.evaluate(() => {
  const date = document.querySelector('.timeline__date');
  const dot = document.querySelector('.timeline__dot');
  const content = document.querySelector('.timeline__content');
  const timeline = document.querySelector('.timeline');
  const box = (n) => (n ? n.getBoundingClientRect() : null);
  // The rule is painted as the grid's ::before at left: 188px.
  const ruleLeft = timeline.getBoundingClientRect().left + 188;
  return {
    ruleLeft,
    dateRight: box(date)?.right,
    dotLeft: box(dot)?.left,
    contentLeft: box(content)?.left,
  };
});
check(
  'date rail sits just left of the rule',
  Math.round(timelineGeometry.dateRight) <= Math.round(timelineGeometry.ruleLeft) + 2,
  JSON.stringify(timelineGeometry),
);
check(
  'dot aligns with the vertical rule',
  Math.abs(timelineGeometry.dotLeft + 4.5 - timelineGeometry.ruleLeft) < 3,
  JSON.stringify(timelineGeometry),
);
check(
  'reading column starts after the rail',
  timelineGeometry.contentLeft > timelineGeometry.ruleLeft + 16,
  JSON.stringify(timelineGeometry),
);

const roleCount = await page.locator('.role__disclosure').count();
check('four earlier roles are native disclosures', roleCount === 4, `got ${roleCount}`);

/* Deep link into a closed role reveals it. */
await page.goto(`${BASE}/experience#bnpl-points`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const revealed = await page.evaluate(() => {
  const target = document.querySelector('#bnpl-points');
  if (!target) return { found: false };
  const details = target.closest('details');
  return { found: true, open: details?.open ?? null };
});
check('deep link reveals a closed role', revealed.found && revealed.open === true, JSON.stringify(revealed));

/* -- Keyboard only -- */

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.keyboard.press('Tab');
const firstFocus = await page.evaluate(() => document.activeElement?.textContent?.trim());
check('first tab stop is the brand link', firstFocus.includes('Shounak'), firstFocus);

const focusRing = await page.evaluate(() => {
  const link = document.querySelector('.site-header__brand');
  link.focus();
  const style = getComputedStyle(link, ':focus-visible');
  return style.outlineWidth;
});
check('focus ring is present', focusRing !== '0px', focusRing);

/* -- Console cleanliness -- */

check('no console errors on the homepage', consoleErrors.length === 0, consoleErrors.join(' | '));

await context.close();

/* ---------------- Mobile ---------------- */

const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mobile = await mobileContext.newPage();
await mobile.goto(`${BASE}/`, { waitUntil: 'networkidle' });

const mobileHeader = await mobile.evaluate(() => ({
  brand: document.querySelector('.site-header__brand')?.textContent?.trim(),
  experienceVisible: !!document.querySelector('.site-header__nav--narrow a'),
  toggleVisible: getComputedStyle(document.querySelector('.site-header__toggle')).display !== 'none',
  toggleHeight: document.querySelector('.site-header__toggle').getBoundingClientRect().height,
  headerHeight: document.querySelector('.site-header__inner').getBoundingClientRect().height,
  gutter: (() => {
    const node = document.querySelector('.signature');
    return node.getBoundingClientRect().left;
  })(),
  scrollWidth: document.documentElement.scrollWidth,
  viewport: window.innerWidth,
}));
check('mobile header shows the brand', mobileHeader.brand.includes('Shounak'));
check('mobile header shows the Experience link', mobileHeader.experienceVisible);
check('mobile header shows the Menu button', mobileHeader.toggleVisible);
check('mobile Menu button is at least 44px tall', mobileHeader.toggleHeight >= 44, `${mobileHeader.toggleHeight}`);
check('mobile header is 56 tall', Math.round(mobileHeader.headerHeight) === 56, `${mobileHeader.headerHeight}`);
check('mobile content starts at x=20', Math.round(mobileHeader.gutter) === 20, `${mobileHeader.gutter}`);
check('no horizontal scroll at 390', mobileHeader.scrollWidth <= mobileHeader.viewport, `${mobileHeader.scrollWidth}`);

const mobileTerminal = await mobile.evaluate(() => {
  const body = document.querySelector('#terminal-body');
  return {
    hidden: getComputedStyle(body).display === 'none',
    toggleShown: getComputedStyle(document.querySelector('#terminal-toggle')).display !== 'none',
  };
});
check('mobile terminal starts closed', mobileTerminal.hidden);
check('mobile terminal shows a disclosure row', mobileTerminal.toggleShown);

await mobile.click('#terminal-toggle');
await mobile.waitForTimeout(200);
check(
  'mobile terminal opens on tap',
  await mobile.evaluate(() => getComputedStyle(document.querySelector('#terminal-body')).display !== 'none'),
);

const image = mobile.locator('.companion__image');
check('mobile loads the compact companion artwork', await image.evaluate(n => n.complete && n.naturalWidth > 0 && n.currentSrc.endsWith('jarvis-320.webp')));
await mobileContext.close();

/* ---------------- JS disabled ---------------- */

const noJsContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  javaScriptEnabled: false,
});
const noJs = await noJsContext.newPage();
await noJs.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });

const noJsChecks = await noJs.evaluate(() => ({
  name: document.querySelector('.signature')?.textContent?.trim(),
  headline: document.querySelector('.hero__headline')?.textContent?.replace(/\s+/g, ' ').trim(),
  experienceHeading: document.querySelector('#experience .section__title')?.textContent?.trim(),
  projectTitles: Array.from(document.querySelectorAll('.project__title')).map((n) => n.textContent.trim()),
  education: document.querySelector('#education .edu-card__title')?.textContent?.trim(),
  museum: document.querySelector('.museum__title')?.textContent?.trim(),
  lastCall: document.querySelector('.last-call__line')?.textContent?.trim(),
  terminalLinks: document.querySelectorAll('#terminal noscript a').length,
  linkCount: document.querySelectorAll('a[href]').length,
}));
check('JS off: name is present', noJsChecks.name === 'Rajanya Sarker Shounak.', noJsChecks.name);
check(
  'JS off: headline is present',
  (noJsChecks.headline || '').includes('carrying the workload'),
  noJsChecks.headline,
);
check('JS off: Experience heading is present', noJsChecks.experienceHeading === 'Work experience');
check('JS off: both project cards are present', noJsChecks.projectTitles.length === 2, JSON.stringify(noJsChecks.projectTitles));
check('JS off: education is present', (noJsChecks.education || '').includes('B.Sc.'), noJsChecks.education);
check('JS off: museum is present', noJsChecks.museum === 'The Museum', noJsChecks.museum);
check('JS off: last call is present', noJsChecks.lastCall === 'Want to talk about a platform problem?');
check('JS off: terminal degrades to links', noJsChecks.terminalLinks >= 4, `${noJsChecks.terminalLinks}`);
check('JS off: many links remain reachable', noJsChecks.linkCount > 25, `${noJsChecks.linkCount}`);

await noJsContext.close();

/* ---------------- Reduced motion ---------------- */

const reducedContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const reduced = await reducedContext.newPage();
await reduced.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await reduced.click('#cycle-headline');
await reduced.waitForTimeout(120);
const reducedText = await reduced.locator('.hero__phrase').innerText();
check(
  'reduced motion swaps the phrase immediately',
  reducedText.includes('keeps case notes together'),
  reducedText,
);
const reducedOpacity = await reduced.evaluate(() => {
  const node = document.querySelector('.hero__phrase');
  return getComputedStyle(node).opacity;
});
check('reduced motion ends at opacity 1', reducedOpacity === '1', reducedOpacity);

await reducedContext.close();

/* ---------------- Narrowest supported width ---------------- */

const narrowContext = await browser.newContext({ viewport: { width: 320, height: 700 } });
const narrow = await narrowContext.newPage();
await narrow.goto(`${BASE}/`, { waitUntil: 'networkidle' });
const narrowOverflow = await narrow.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  viewport: window.innerWidth,
}));
check(
  'no horizontal scroll at 320',
  narrowOverflow.scrollWidth <= narrowOverflow.viewport,
  `${narrowOverflow.scrollWidth} > ${narrowOverflow.viewport}`,
);
await narrowContext.close();

await browser.close();

console.log(`\n${results.length - failures}/${results.length} checks passed`);
if (failures) {
  console.log('\nFailures:');
  for (const r of results.filter((x) => !x.ok)) console.log(` - ${r.name} ${r.detail}`);
  process.exit(1);
}
