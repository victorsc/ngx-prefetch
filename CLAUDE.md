# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
yarn build       # Compile TypeScript + copy schemas, templates, schematics to dist/
yarn test        # Run Jest test suite
yarn lint        # Run ESLint on src/
yarn clean       # Remove dist/
```

Run a single test file:
```bash
yarn test -- testing/basic.spec.ts
```

Run tests matching a name pattern:
```bash
yarn test -- --testNamePattern="test name here"
```

## Project Overview

`@o3r/ngx-prefetch` is an Angular CLI builder that generates a `ngxPrefetch.js` script. When included in an Angular app's HTML, this script uses the browser's idle time to preload resources (via `<link rel="prefetch">`) before the Angular app finishes loading. It reads the Angular Service Worker manifest (`ngsw.json`) to know which assets to prefetch.

## Architecture

### Builder Pipeline (`src/index.ts`)

The main export is an Angular DevKit builder. When invoked via `ng run app:generate-prefetch`, it:

1. Reads `ngsw.json` (the Angular Service Worker manifest)
2. Filters resources using `getResArray()` based on configured options
3. Renders `src/templates/prefetch.mustache` with the filtered resources + config
4. Bundles the rendered output with Webpack → `ngxPrefetch.js`

Key exported utilities:
- `getResArray()` — filters the ngsw.json asset groups into a prefetch resource list
- `filterOptions()` — extracts allowed options from the builder schema

### Schematic (`src/schematics/ng-add/`)

The `ng add` schematic patches the consuming app's `angular.json` (adds the `generate-prefetch` target) and `package.json` (adds a `generate:prefetch` script). It warns if `ngsw-config.json` is absent.

### Template (`src/templates/prefetch.mustache`)

A Mustache template that compiles to the runtime JavaScript. It handles:
- Resource type detection (script, style, image, font, etc.) for the `as` attribute
- Static content, localization with fallback locale mapping, and dynamic content overrides
- CORS attribute handling

### Testing

The single test file is `testing/basic.spec.ts`. It tests `getResArray()` and `filterOptions()` using fixtures in `testing/mocks.ts`.

## Example App & E2E Tests (`examples/my-ngsw-app/`)

This is a real Angular app that integrates the builder and serves as the E2E test harness. It uses `@o3r/ngx-prefetch: ../../` (local path), so changes to the builder are immediately reflected.

**How it works:**
- Multiple prefetch landing pages load different `ngxPrefetch*.js` variants and show a "Launch the app" link
- An Express test server (`testing/server/index.ts`) serves `dist/browser/` and replaces the four runtime placeholders (`{LANG}`, `{DYNAMIC_CONTENT_PATH}`, `{DYNAMIC_CONTENT_FILES}`, `{STATICS_FULL_PATH}`) in `.js` requests based on query params
- Playwright's `webServer` config auto-starts and stops the Express server around tests

**Running E2E tests** (from `examples/my-ngsw-app/`):

```bash
# 1. Build: Angular production build + all 3 ngxPrefetch variants + localization fixtures
npm run build:prod

# 2. Run Playwright tests (server auto-starts on port 8080)
npm run test:e2e
```

`build:prod` runs: clean → `ng build --configuration production` → `generate:prefetch:all` → `create:localizations`

`generate:prefetch:all` produces three script variants in `dist/browser/`:
- `ngxPrefetch.js` / `ngxPrefetch.default.js` — default options
- `ngxPrefetch.noCrossorigin.js` — `crossorigin: false`
- `ngxPrefetch.withFallback.js` — `fallbackLocalesMap: { "en-AU": "en-GB", "en-*": "en", "fr-*": "fr" }`

**Landing pages and what they test:**

| Page | Script | Feature tested |
|---|---|---|
| `prefetch.html` | `ngxPrefetch.js` | baseline / attributes |
| `prefetch-nocors.html` | `ngxPrefetch.noCrossorigin.js` | crossorigin=false |
| `prefetch-i18n.html` | `ngxPrefetch.js?lang=fr&dynamicPath=...` | localization |
| `prefetch-fallback.html` | `ngxPrefetch.withFallback.js?lang=en-AU&...` | fallback locale map |
| `prefetch-statics.html` | `ngxPrefetch.js?staticsPath=http://localhost:8080` | custom staticsFullPath |

**What the E2E specs verify:**

Each spec has a correctness section (right `<link>` elements created) and a **performance assertion** (prefetch path loads the app faster than a direct cold load under slow-3G throttle — ~400 Kbps, 400 ms latency).

| Spec | Correctness checks | Perf |
|---|---|---|
| `basic.spec.ts` | 14 links injected, app title | yes |
| `prefetch-attributes.spec.ts` | crossorigin present/absent, `as` attribute per extension | yes |
| `prefetch-localization.spec.ts` | correct locale link, no links without placeholders | yes |
| `prefetch-fallback.spec.ts` | direct/wildcard/base fallback chains | yes |
| `prefetch-statics.spec.ts` | all hrefs start with configured staticsPath | yes |

**Shared perf helper:** `testing/helpers/perf.ts` — `measureLoadWithPrefetch()` and `measureDirectLoad()` using CDP `Network.emulateNetworkConditions`.

### Key Dependencies

- `@angular-devkit/architect` — builder framework integration
- `@angular-devkit/schematics` — ng-add schematic
- `mustache` — template rendering
- `webpack` — bundles the rendered template into the final script

## CI

GitHub Actions (`.github/workflows/`):
- **CI.yml**: build → test → lint → E2E on every push
- **code-checks.yml**: markdown link check + knip (unused exports) on PRs
- **npm-publish.yml**: publishes to npm on release

Yarn 4 with zero-installs is used; the `.yarn/` directory is committed.
