/**
 * Capture screenshots at every breakpoint the brief lists.
 *
 *   node scripts/shoot.mjs
 */

import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:4321';
const EXECUTABLE =
  process.env.CHROMIUM_PATH ||
  '/Users/newadmin/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell';

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: EXECUTABLE });

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900, mobile: false },
  { name: '960x800', width: 960, height: 800, mobile: false },
  { name: '768x1024', width: 768, height: 1024, mobile: false },
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '320x700', width: 320, height: 700, mobile: true },
];

for (const viewport of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.mobile ? 2 : 1,
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile,
  });
  const page = await context.newPage();

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `home-${viewport.name}.png`) });
  await page.screenshot({
    path: path.join(outDir, `home-${viewport.name}-full.png`),
    fullPage: true,
  });

  await page.goto(`${BASE}/experience`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `exp-${viewport.name}.png`) });
  await page.screenshot({
    path: path.join(outDir, `exp-${viewport.name}-full.png`),
    fullPage: true,
  });

  // Jarvis open, terminal output and the museum band.
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.click('#ask-jarvis');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `jarvis-${viewport.name}.png`) });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // On phones the terminal starts closed; open it before typing.
  const toggle = page.locator('#terminal-toggle');
  if (await toggle.getAttribute('aria-expanded') === 'false') {
    await toggle.click();
    await page.waitForTimeout(250);
  }
  await page.fill('#terminal-input', 'work');
  await page.press('#terminal-input', 'Enter');
  await page.waitForTimeout(300);
  const terminal = await page.locator('#terminal').boundingBox();
  if (terminal) {
    await page.screenshot({
      path: path.join(outDir, `terminal-${viewport.name}.png`),
      clip: {
        x: terminal.x,
        y: Math.max(0, terminal.y),
        width: terminal.width,
        height: Math.min(terminal.height, viewport.height),
      },
    });
  }

  await page.goto(`${BASE}/#museum`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, `museum-${viewport.name}.png`) });

  console.log(`captured ${viewport.name}`);
  await context.close();
}

await browser.close();
console.log(`Screenshots written to ${outDir}`);
