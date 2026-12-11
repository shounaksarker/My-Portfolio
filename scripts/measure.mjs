/**
 * Performance measurement.
 *
 * Measures the cold mobile load of the homepage with the cache disabled at
 * 390x844, over three throttled runs, and reports:
 *   - total transfer size on the first load before any scroll or interaction
 *   - initial JavaScript transfer size
 *   - LCP and CLS (median of the three runs)
 *
 *   node scripts/measure.mjs
 */

import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL || 'http://localhost:4321';
const EXECUTABLE =
  process.env.CHROMIUM_PATH ||
  '/Users/newadmin/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const RUNS = 3;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const browser = await chromium.launch({ executablePath: EXECUTABLE });

const runs = [];

for (let index = 0; index < RUNS; index += 1) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    bypassCSP: true,
  });

  // Cache disabled: every run is a cold load.
  await context.route('**/*', async (route) => {
    const headers = { ...route.request().headers() };
    delete headers['if-none-match'];
    delete headers['if-modified-since'];
    await route.continue({ headers });
  });

  const page = await context.newPage();

  const client = await context.newCDPSession(page);
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });

  // Throttle to a representative mobile connection.
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const requests = [];
  client.on('Network.requestWillBeSent', (event) => {
    requests.push({
      requestId: event.requestId,
      url: event.request.url,
      type: event.type || 'Other',
      mime: event.request.headers?.Accept || '',
      bytes: 0,
      status: 0,
    });
  });
  client.on('Network.responseReceived', (event) => {
    const entry = requests.find((r) => r.url === event.response.url);
    if (entry) entry.status = event.response.status;
  });
  client.on('Network.loadingFinished', (event) => {
    const entry = requests.find((r) => r.requestId === event.requestId);
    if (entry) entry.bytes = event.encodedDataLength;
  });

  await page.goto(`${BASE}/`, { waitUntil: 'load' });

  // Collect metrics right after the load: no scroll, no interaction.
  const metrics = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let lcp = 0;
        let cls = 0;
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) lcp = entry.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch {
          /* LCP is not observable in this browser */
        }
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput) cls += entry.value;
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {
          /* CLS is not observable in this browser */
        }
        const read = () => {
          const navigation = performance.getEntriesByType('navigation')[0];
          const paint = performance.getEntriesByType('paint');
          resolve({
            lcp: Math.round(lcp),
            cls: Number(cls.toFixed(4)),
            fcp: Math.round(paint.find((p) => p.name === 'first-contentful-paint')?.startTime || 0),
            domContentLoaded: Math.round(navigation?.domContentLoadedEventEnd || 0),
            load: Math.round(navigation?.loadEventEnd || 0),
            transferSize: navigation?.transferSize || 0,
          });
        };
        // Give the LCP entry a moment to settle.
        setTimeout(read, 1200);
      }),
  );

  const totals = requests.reduce(
    (acc, r) => {
      acc.total += r.bytes || 0;
      if (r.type === 'Script') acc.js += r.bytes || 0;
      if (r.type === 'Stylesheet') acc.css += r.bytes || 0;
      if (r.type === 'Font') acc.font += r.bytes || 0;
      if (r.type === 'Image') acc.image += r.bytes || 0;
      if (r.type === 'Document') acc.document += r.bytes || 0;
      return acc;
    },
    { total: 0, js: 0, css: 0, font: 0, image: 0, document: 0 },
  );

  runs.push({ metrics, totals, requestCount: requests.length });

  console.log(
    `run ${index + 1}: total ${(totals.total / 1024).toFixed(1)} KB | ` +
      `js ${(totals.js / 1024).toFixed(1)} KB | css ${(totals.css / 1024).toFixed(1)} KB | ` +
      `font ${(totals.font / 1024).toFixed(1)} KB | img ${(totals.image / 1024).toFixed(1)} KB | ` +
      `LCP ${metrics.lcp}ms | CLS ${metrics.cls} | FCP ${metrics.fcp}ms | ${requests.length} requests`,
  );

  if (index === 0) {
    console.log('\n  requests:');
    for (const r of requests) {
      console.log(
        `    ${String(r.type).padEnd(10)} ${String(Math.round((r.bytes || 0) / 1024 * 10) / 10).padStart(7)} KB  ${r.url.replace(BASE, '')}`,
      );
    }
    console.log('');
  }

  await context.close();
}

await browser.close();

const summary = {
  'total transfer KB (median)': (median(runs.map((r) => r.totals.total)) / 1024).toFixed(1),
  'initial JS KB (median)': (median(runs.map((r) => r.totals.js)) / 1024).toFixed(1),
  'CSS KB (median)': (median(runs.map((r) => r.totals.css)) / 1024).toFixed(1),
  'font KB (median)': (median(runs.map((r) => r.totals.font)) / 1024).toFixed(1),
  'image KB (median)': (median(runs.map((r) => r.totals.image)) / 1024).toFixed(1),
  'LCP ms (median)': Math.round(median(runs.map((r) => r.metrics.lcp))),
  'FCP ms (median)': Math.round(median(runs.map((r) => r.metrics.fcp))),
  'CLS (median)': median(runs.map((r) => r.metrics.cls)),
  'requests (median)': Math.round(median(runs.map((r) => r.requestCount))),
};

console.log('--- summary (cold, cache disabled, 390x844, 1.6Mbps / 150ms RTT / 4x CPU) ---');
for (const [key, value] of Object.entries(summary)) {
  console.log(`${key.padEnd(30)} ${value}`);
}
