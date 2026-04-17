import { test, expect } from '@playwright/test';
import { measureDirectLoad, measureLoadWithPrefetch } from '../helpers/perf';

const BASE = 'http://localhost:8080';

test.describe('localization prefetch', () => {
  test('injects the correct localization link for the given language', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-i18n.html`);
    await page.waitForLoadState('networkidle');

    const frLink = page.locator('link[rel="prefetch"][href="/localizations/fr.json"]');
    await expect(frLink).toHaveCount(1);
  });

  test('does not inject dynamic content links when placeholders are unreplaced', async ({ page }) => {
    await page.goto(`${BASE}/prefetch.html`);
    await page.waitForLoadState('networkidle');

    const locLinks = page.locator('link[rel="prefetch"][href*="localizations"]');
    await expect(locLinks).toHaveCount(0);
  });

  test('prefetch landing page with i18n loads the app faster than direct load', async ({ browser }) => {
    const prefetchDuration = await measureLoadWithPrefetch(browser, `${BASE}/prefetch-i18n.html`);
    const directDuration = await measureDirectLoad(browser, `${BASE}/index.html`);

    console.log(`[localization] prefetch=${prefetchDuration.toFixed(0)}ms  direct=${directDuration.toFixed(0)}ms`);
    expect(prefetchDuration).toBeLessThan(directDuration);
  });
});
