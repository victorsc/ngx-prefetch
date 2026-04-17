import { test, expect } from '@playwright/test';
import { measureDirectLoad, measureLoadWithPrefetch } from '../helpers/perf';

const BASE = 'http://localhost:8080';
const DYNAMIC_FILES = '["localizations/en.json","localizations/en-GB.json","localizations/fr.json","localizations/de.json"]';

// fallbackLocalesMap baked into ngxPrefetch.withFallback.js:
//   "en-AU" → "en-GB"  (direct match)
//   "en"    → "en"     (base language match after region strip)
//   "fr"    → "fr"     (base language match after region strip)
//   "*"     → "en"     (catch-all)

function makeLandingHtml(lang: string): string {
  const scriptSrc = `${BASE}/ngxPrefetch.withFallback.js?lang=${lang}&dynamicPath=&dynamicFiles=${encodeURIComponent(DYNAMIC_FILES)}`;
  return `<html><head><script src="${scriptSrc}"></script></head><body><a href="/">Launch the app</a></body></html>`;
}

test.describe('fallback locale map', () => {
  test('en-AU falls back to en-GB (direct mapping)', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-fallback.html`);
    await page.waitForLoadState('networkidle');

    await expect(page.locator('link[rel="prefetch"][href="/localizations/en-GB.json"]')).toHaveCount(1);
  });

  test('en-US falls back to en (wildcard en-* → en)', async ({ page }) => {
    await page.route(`${BASE}/test-fallback-en-us`, (route) =>
      route.fulfill({ contentType: 'text/html', body: makeLandingHtml('en-US') })
    );
    await page.goto(`${BASE}/test-fallback-en-us`);
    await page.waitForLoadState('networkidle');

    await expect(page.locator('link[rel="prefetch"][href="/localizations/en.json"]')).toHaveCount(1);
  });

  test('fr-CA falls back to fr (wildcard fr-* → fr)', async ({ page }) => {
    await page.route(`${BASE}/test-fallback-fr-ca`, (route) =>
      route.fulfill({ contentType: 'text/html', body: makeLandingHtml('fr-CA') })
    );
    await page.goto(`${BASE}/test-fallback-fr-ca`);
    await page.waitForLoadState('networkidle');

    await expect(page.locator('link[rel="prefetch"][href="/localizations/fr.json"]')).toHaveCount(1);
  });

  test('de matches directly without fallback', async ({ page }) => {
    await page.route(`${BASE}/test-fallback-de`, (route) =>
      route.fulfill({ contentType: 'text/html', body: makeLandingHtml('de') })
    );
    await page.goto(`${BASE}/test-fallback-de`);
    await page.waitForLoadState('networkidle');

    await expect(page.locator('link[rel="prefetch"][href="/localizations/de.json"]')).toHaveCount(1);
  });

  test('prefetch with fallback locale loads the app faster than direct load', async ({ browser }) => {
    const prefetchDuration = await measureLoadWithPrefetch(browser, `${BASE}/prefetch-fallback.html`);
    const directDuration = await measureDirectLoad(browser, `${BASE}/index.html`);

    console.log(`[fallback] prefetch=${prefetchDuration.toFixed(0)}ms  direct=${directDuration.toFixed(0)}ms`);
    expect(prefetchDuration).toBeLessThan(directDuration);
  });
});
