# ngx-prefetch E2E Test Report

This report documents the E2E test suite for the `@o3r/ngx-prefetch` Angular builder, covering both functional correctness and measured performance gains across simulated network conditions.

---

## Test infrastructure

### Architecture

The test suite replaces the previous static `http-server` setup with a purpose-built Express server (`testing/server/index.ts`) that performs runtime placeholder substitution in `ngxPrefetch*.js` files before serving them. This allows each test to exercise a different feature combination without requiring a separate build.

**Server placeholder replacement** (via query params on the JS request):

| Query param | Replaces | Controls |
|---|---|---|
| `?lang=fr` | `{LANG}` | Which localization file to prefetch |
| `?dynamicPath=<base>` | `{DYNAMIC_CONTENT_PATH}` | Base URL for i18n content |
| `?dynamicFiles=[...]` | `{DYNAMIC_CONTENT_FILES}` | List of available i18n files |
| `?staticsPath=<url>` | `{STATICS_FULL_PATH}` | Base URL for static assets |

**Three script variants** are produced at build time:

| File | Builder options |
|---|---|
| `ngxPrefetch.js` | defaults (`crossorigin: true`) |
| `ngxPrefetch.noCrossorigin.js` | `crossorigin: false` |
| `ngxPrefetch.withFallback.js` | `fallbackLocalesMap: { "en-AU": "en-GB", "en": "en", "fr": "fr", "*": "en" }` |

### Running tests

```bash
cd examples/my-ngsw-app

# First time (or after changing builder source):
npm run build:prod       # Angular build + all 3 JS variants + localization fixtures

# Run suite (server auto-starts on port 8080 via Playwright webServer):
npm run test:e2e

# Run benchmark only:
npx playwright test --config testing/playwright.config.ts --browser=chromium --workers=1 testing/specs/benchmark.spec.ts
```

---

## Functional test results

**16 tests — 16 passed** across 3 independent runs.

### `basic.spec.ts` (existing)
| Test | Result |
|---|---|
| Loads fast with prefetch mechanism | ✅ pass |
| Takes a while to load on bad network | ✅ pass |

### `prefetch-attributes.spec.ts`
| Test | Result |
|---|---|
| All links have `crossorigin` attribute by default | ✅ pass |
| No `crossorigin` attribute when `crossorigin: false` | ✅ pass |
| `as` attribute matches resource type by extension (js→script, css→style, woff2→font, png→image, html→document) | ✅ pass |
| Prefetch landing page loads app faster than direct load | ✅ pass |

### `prefetch-localization.spec.ts`
| Test | Result |
|---|---|
| Injects correct locale link (`/localizations/fr.json`) for configured language | ✅ pass |
| No dynamic content links when `{DYNAMIC_CONTENT_FILES}` placeholder is unreplaced | ✅ pass |
| Prefetch landing page with i18n loads app faster than direct load | ✅ pass |

### `prefetch-fallback.spec.ts`

Fallback map: `{ "en-AU": "en-GB", "en": "en", "fr": "fr", "*": "en" }`

| Test | Input lang | Expected link | Result |
|---|---|---|---|
| Direct mapping | `en-AU` | `/localizations/en-GB.json` | ✅ pass |
| Base language match after region strip | `en-US` | `/localizations/en.json` | ✅ pass |
| Base language match after region strip | `fr-CA` | `/localizations/fr.json` | ✅ pass |
| Exact match, no fallback needed | `de` | `/localizations/de.json` | ✅ pass |
| Prefetch with fallback loads app faster than direct | — | — | ✅ pass |

### `prefetch-statics.spec.ts`
| Test | Result |
|---|---|
| All `<link>` hrefs start with configured `staticsFullPath` | ✅ pass |
| Prefetch landing page with custom statics loads app faster than direct | ✅ pass |

---

## Performance benchmark

### Methodology

Each measurement uses a **fresh browser context** (no HTTP cache) to ensure a fair cold-start comparison:

- **Prefetch path**: load the landing page on an unthrottled connection, wait until all `<link rel="prefetch">` resources appear in `performance.getEntriesByType('resource')` (confirming they are in the prefetch cache), then apply network throttle and navigate to the app.
- **Direct path**: fresh context, apply throttle immediately, navigate directly to `/index.html`.
- **Readiness signal**: `document.title === 'MyNgswApp'` (Angular has bootstrapped and rendered).
- **Throttle tool**: Chromium DevTools Protocol `Network.emulateNetworkConditions`.

App bundle size: **274 KB raw** / **76 KB gzip** (main + polyfills + styles).

### Results (averaged over 2 runs)

| Network | Direct load | Prefetch load | Speedup | Time saved |
|---|---|---|---|---|
| Slow 3G (~400 Kbps, 400ms RTT) | 6,445 ms | 496 ms | **13×** | **92%** |
| Regular 3G (~750 Kbps, 100ms RTT) | 643 ms | 169 ms | **3.8×** | **74%** |
| Fast 3G (~1.5 Mbps, 40ms RTT) | 332 ms | 101 ms | **3.3×** | **70%** |
| 4G / LTE (~4 Mbps, 20ms RTT) | 163 ms | 78 ms | **2.1×** | **52%** |

> The prefetch load time on Slow 3G (~500ms) represents only the Angular bootstrap cost after all assets are already in the browser's prefetch cache. The 400ms RTT alone accounts for most of that.

### Why the gains are so large on slow networks

On a slow 3G connection, downloading the 274KB app bundle dominates load time. Without prefetch, the user stares at a blank page while the browser fetches `main.js`, `polyfills.js`, etc. sequentially. With the prefetch landing page, these downloads happen in the background while the user reads the landing page content — by the time they click "Launch the app" the browser already has everything cached.

The speedup decreases on faster networks because the download time becomes smaller relative to the fixed Angular bootstrap cost (~80–100ms locally).

---

## Notes on correctness fixes discovered during testing

1. **`fallbackLocalesMap` wildcard semantics**: The `"en-*"` key style has no special meaning in the builder — the runtime does a plain object key lookup after stripping the region code (`"en-US"` → look up `"en"`). The working fallback map uses base language codes (`"en": "en"`, `"fr": "fr"`) and the literal `"*"` for the catch-all. The angular.json target was updated accordingly.

2. **Performance metric choice**: Using `page.waitForLoadState('networkidle')` as the readiness signal inflates prefetch load times because the Angular Service Worker and ngsw.json fetches keep the network busy even when app assets are cached. Using `document.title === 'MyNgswApp'` (Angular bootstrap complete) gives a clean signal of actual perceived load time.

3. **Browser context isolation**: Both prefetch and direct measurements must use separate `browser.newContext()` instances to prevent HTTP cache sharing from contaminating the direct-load baseline.
