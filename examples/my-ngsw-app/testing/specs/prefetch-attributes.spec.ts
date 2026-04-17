import { test, expect } from '@playwright/test';
import { measureDirectLoad, measureLoadWithPrefetch } from '../helpers/perf';

const BASE = 'http://localhost:8080';

test.describe('prefetch link attributes', () => {
  test('all links have crossorigin by default', async ({ page }) => {
    await page.goto(`${BASE}/prefetch.html`);
    await page.waitForLoadState('networkidle');

    const links = page.locator('link[rel="prefetch"]');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      await expect(links.nth(i)).toHaveAttribute('crossorigin', '');
    }
  });

  test('no crossorigin attribute when crossorigin=false', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-nocors.html`);
    await page.waitForLoadState('networkidle');

    const links = page.locator('link[rel="prefetch"]');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const attr = await links.nth(i).getAttribute('crossorigin');
      expect(attr).toBeNull();
    }
  });

  test('as attribute matches resource type by extension', async ({ page }) => {
    await page.goto(`${BASE}/prefetch.html`);
    await page.waitForLoadState('networkidle');

    const links = page.locator('link[rel="prefetch"]');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);

    const extensionToAs: Record<string, string> = {
      js: 'script',
      css: 'style',
      html: 'document',
      png: 'image', jpg: 'image', gif: 'image',
      eot: 'font', ttf: 'font', woff: 'font', woff2: 'font'
    };

    for (let i = 0; i < count; i++) {
      const href = await links.nth(i).getAttribute('href') ?? '';
      const ext = href.split('.').pop()?.split('?')[0] ?? '';
      const expectedAs = extensionToAs[ext];
      if (expectedAs) {
        await expect(links.nth(i)).toHaveAttribute('as', expectedAs);
      }
    }
  });

  test('prefetch landing page loads the app faster than direct load', async ({ browser }) => {
    const prefetchDuration = await measureLoadWithPrefetch(browser, `${BASE}/prefetch.html`);
    const directDuration = await measureDirectLoad(browser, `${BASE}/index.html`);

    console.log(`[attributes] prefetch=${prefetchDuration.toFixed(0)}ms  direct=${directDuration.toFixed(0)}ms`);
    expect(prefetchDuration).toBeLessThan(directDuration);
  });
});
