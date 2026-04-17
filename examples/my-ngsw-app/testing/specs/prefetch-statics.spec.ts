import { test, expect } from '@playwright/test';
import { measureDirectLoad, measureLoadWithPrefetch } from '../helpers/perf';

const BASE = 'http://localhost:8080';

test.describe('staticsFullPath', () => {
  test('all prefetch link hrefs use the configured staticsFullPath', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-statics.html`);
    await page.waitForLoadState('networkidle');

    const links = page.locator('link[rel="prefetch"]');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const href = await links.nth(i).getAttribute('href') ?? '';
      expect(href).toMatch(/^http:\/\/localhost:8080/);
    }
  });

  test('prefetch landing page with custom staticsPath loads the app faster than direct load', async ({ browser }) => {
    // staticsPath=http://localhost:8080 so prefetch links resolve locally and resources are reachable
    const prefetchDuration = await measureLoadWithPrefetch(browser, `${BASE}/prefetch-statics.html`);
    const directDuration = await measureDirectLoad(browser, `${BASE}/index.html`);

    console.log(`[statics] prefetch=${prefetchDuration.toFixed(0)}ms  direct=${directDuration.toFixed(0)}ms`);
    expect(prefetchDuration).toBeLessThan(directDuration);
  });
});
