import { Browser } from '@playwright/test';

const slow3G = {
  offline: false,
  downloadThroughput: 50_000,  // ~400 Kbps
  uploadThroughput: 50_000,
  latency: 400
};

const noThrottle = {
  offline: false,
  downloadThroughput: -1,
  uploadThroughput: -1,
  latency: 0
};

const APP_READY_TITLE = 'MyNgswApp';

/**
 * Waits until all <link rel="prefetch"> hrefs appear in resource timing entries,
 * meaning the browser has finished downloading them into the prefetch cache.
 */
async function waitForPrefetchesToComplete(page: import('@playwright/test').Page, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const done = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="prefetch"]'));
      if (links.length === 0) return false;
      const fetched = new Set(performance.getEntriesByType('resource').map((e) => e.name));
      return links.every((l) => fetched.has(l.href));
    });
    if (done) return;
    await page.waitForTimeout(200);
  }
  throw new Error('Timed out waiting for prefetch downloads to complete');
}

/**
 * Loads the prefetch landing page in a fresh context (no cache), waits for all prefetch
 * resources to download, then throttles to slow-3G and navigates to the app.
 * Returns ms from click until the Angular app is fully rendered (title set).
 */
export async function measureLoadWithPrefetch(browser: Browser, prefetchPageUrl: string): Promise<number> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const client = await context.newCDPSession(page);

  await client.send('Network.emulateNetworkConditions', noThrottle);
  await page.goto(prefetchPageUrl);
  await page.waitForLoadState('networkidle');
  await waitForPrefetchesToComplete(page);

  // Throttle after prefetch cache is warm
  await client.send('Network.emulateNetworkConditions', slow3G);

  const start = Date.now();
  await page.click('a:has-text("Launch the app")');
  await page.waitForFunction((title) => document.title === title, APP_READY_TITLE, { timeout: 60_000 });
  const duration = Date.now() - start;

  await context.close();
  return duration;
}

/**
 * Navigates directly to the app in a fresh context (no cache) under slow-3G.
 * Returns ms until the Angular app is fully rendered (title set).
 */
export async function measureDirectLoad(browser: Browser, appUrl: string): Promise<number> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const client = await context.newCDPSession(page);

  await client.send('Network.emulateNetworkConditions', slow3G);

  const start = Date.now();
  await page.goto(appUrl);
  await page.waitForFunction((title) => document.title === title, APP_READY_TITLE, { timeout: 60_000 });
  const duration = Date.now() - start;

  await context.close();
  return duration;
}
