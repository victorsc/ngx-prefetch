/**
 * Benchmark spec — not part of the CI suite. Run manually to collect perf figures
 * across different simulated network conditions.
 */
import { test } from '@playwright/test';
import { Browser } from '@playwright/test';

const BASE = 'http://localhost:8080';
const APP_READY_TITLE = 'MyNgswApp';

const NETWORK_PRESETS = [
  { name: 'Slow 3G',    dl: 50_000,    ul: 50_000,    latency: 400 },
  { name: 'Regular 3G', dl: 750_000,   ul: 250_000,   latency: 100 },
  { name: 'Fast 3G',    dl: 1_500_000, ul: 750_000,   latency: 40  },
  { name: '4G/LTE',     dl: 4_000_000, ul: 3_000_000, latency: 20  },
];

async function waitForPrefetches(page: import('@playwright/test').Page): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const done = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="prefetch"]'));
      if (links.length === 0) return false;
      const fetched = new Set(performance.getEntriesByType('resource').map(e => e.name));
      return links.every(l => fetched.has(l.href));
    });
    if (done) return;
    await page.waitForTimeout(200);
  }
}

async function measure(browser: Browser, preset: typeof NETWORK_PRESETS[0], prefetchUrl: string, appUrl: string) {
  const throttle = { offline: false, downloadThroughput: preset.dl, uploadThroughput: preset.ul, latency: preset.latency };
  const noThrottle = { offline: false, downloadThroughput: -1, uploadThroughput: -1, latency: 0 };

  // --- prefetch path ---
  const ctxP = await browser.newContext();
  const pageP = await ctxP.newPage();
  const cdpP = await ctxP.newCDPSession(pageP);
  await cdpP.send('Network.emulateNetworkConditions', noThrottle);
  await pageP.goto(prefetchUrl);
  await pageP.waitForLoadState('networkidle');
  await waitForPrefetches(pageP);
  await cdpP.send('Network.emulateNetworkConditions', throttle);
  const t0p = Date.now();
  await pageP.click('a:has-text("Launch the app")');
  await pageP.waitForFunction((t) => document.title === t, APP_READY_TITLE, { timeout: 60_000 });
  const prefetchMs = Date.now() - t0p;
  await ctxP.close();

  // --- direct path ---
  const ctxD = await browser.newContext();
  const pageD = await ctxD.newPage();
  const cdpD = await ctxD.newCDPSession(pageD);
  await cdpD.send('Network.emulateNetworkConditions', throttle);
  const t0d = Date.now();
  await pageD.goto(appUrl);
  await pageD.waitForFunction((t) => document.title === t, APP_READY_TITLE, { timeout: 60_000 });
  const directMs = Date.now() - t0d;
  await ctxD.close();

  return { prefetchMs, directMs, speedupX: (directMs / prefetchMs).toFixed(1), savingPct: (((directMs - prefetchMs) / directMs) * 100).toFixed(0) };
}

for (const preset of NETWORK_PRESETS) {
  test(`benchmark: ${preset.name}`, async ({ browser }) => {
    const result = await measure(browser, preset, `${BASE}/prefetch.html`, `${BASE}/index.html`);
    console.log(`\n[${preset.name}] prefetch=${result.prefetchMs}ms  direct=${result.directMs}ms  speedup=${result.speedupX}x  saving=${result.savingPct}%`);
  });
}
