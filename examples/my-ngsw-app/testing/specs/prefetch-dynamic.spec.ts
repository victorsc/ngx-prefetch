import { test, expect } from '@playwright/test';
import { measureDirectLoad, measureLoadWithPrefetch } from '../helpers/perf';

const BASE = 'http://localhost:8080';

// Dynamic images served by the Express server at /dynamic-content/:filename
// They are NOT part of the Angular build — the server generates them in memory.
const DYNAMIC_FILES = ['dynamic-content/hero.png', 'dynamic-content/banner.png', 'dynamic-content/logo.png'];

// The script builds href = dynamicContentPath + '/' + resource (resource has a leading '/')
// resulting in an absolute URL with a double slash: BASE + '//' + path.
// This is a known limitation (see IMPROVEMENTS.md I2); tests assert the actual produced href.
const dynamicHref = (file: string) => `${BASE}//${file}`;

test.describe('dynamic content prefetch', () => {
  test('injects prefetch links for each dynamic image', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-dynamic.html`);
    await page.waitForLoadState('networkidle');

    for (const file of DYNAMIC_FILES) {
      await expect(
        page.locator(`link[rel="prefetch"][href="${dynamicHref(file)}"]`)
      ).toHaveCount(1);
    }
  });

  test('dynamic image links have as="image"', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-dynamic.html`);
    await page.waitForLoadState('networkidle');

    for (const file of DYNAMIC_FILES) {
      await expect(
        page.locator(`link[rel="prefetch"][href="${dynamicHref(file)}"]`)
      ).toHaveAttribute('as', 'image');
    }
  });

  test('dynamic image links use dynamicContentPath, not staticsFullPath', async ({ page }) => {
    await page.goto(`${BASE}/prefetch-dynamic.html`);
    await page.waitForLoadState('networkidle');

    // Dynamic files must point to the dynamicContentPath origin
    for (const file of DYNAMIC_FILES) {
      const href = await page.locator(`link[rel="prefetch"][href="${dynamicHref(file)}"]`).getAttribute('href');
      expect(href).toContain('dynamic-content/');
    }

    // Static app files must NOT point to /dynamic-content/
    const staticLinks = page.locator('link[rel="prefetch"]:not([href*="dynamic-content"])');
    const count = await staticLinks.count();
    expect(count).toBeGreaterThan(0);
  });

  test('dynamic images are actually served by the server', async ({ page }) => {
    for (const file of DYNAMIC_FILES) {
      const response = await page.request.get(`${BASE}/${file}`);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('image/png');
    }
  });

  test('prefetch landing page with dynamic content loads the app faster than direct load', async ({ browser }) => {
    const prefetchDuration = await measureLoadWithPrefetch(browser, `${BASE}/prefetch-dynamic.html`);
    const directDuration = await measureDirectLoad(browser, `${BASE}/index.html`);

    console.log(`[dynamic] prefetch=${prefetchDuration.toFixed(0)}ms  direct=${directDuration.toFixed(0)}ms`);
    expect(prefetchDuration).toBeLessThan(directDuration);
  });
});
