# Known Bugs & Improvement Proposals

Found during E2E test implementation. Ordered by severity.

---

## Bugs

### B1 — Webpack error message always reads `"true"` (`src/index.ts:151`)

```ts
error: `Webpack transpilation failed. ${err || stats.hasErrors()}`
```

`stats.hasErrors()` returns a boolean, so the message is always `"Webpack transpilation failed. true"`. Should be:

```ts
error: `Webpack transpilation failed.\n${err?.message ?? stats.toString({ errors: true })}`
```

### B2 — `compiler.close()` never called after `compiler.run()` (`src/index.ts:145–158`)

Webpack 5 requires `compiler.close()` after `compiler.run()` to flush internal caches and release file watchers. Without it the process may hang in some environments.

```ts
compiler.run((err, stats) => {
  compiler.close(() => { /* resolve here */ });
});
```

### B3 — `localizationPattern` in the no-dynamic-content branch prepends an extra `/` (`src/templates/prefetch.mustache:86`)

When `hasDynamicContent` is false but `{LANG}` is replaced, the script pushes:
```js
resList.push(`/{{{localizationPattern}}}`);   // → "/localizations/fr.json"
```
Then in `resList.forEach`, `fullPath = staticsFullPath` (default `'.'`) and the concatenation becomes `'.' + '/localizations/fr.json'` = `'./localizations/fr.json'` — a relative URL — while all other links are absolute paths like `/main.js`. The extra leading `/` in the template literal is inconsistent with how the statics path is joined in the rest of the loop.

### B4 — `tempPrefetch.js` leaks if `compiler.run` throws synchronously (`src/index.ts:132–158`)

`fs.unlinkSync` is called inside the `run` callback, which only fires on async completion. A synchronous throw (bad config, missing entry) would leave `tempPrefetch.js` in the output folder.

---

## Improvement Proposals

### I1 — `fallbackLocalesMap` wildcard key semantics are not what users expect (`src/templates/prefetch.mustache:68–78`, `src/schema.json`)

The runtime looks up `fallbackLocalesMap[baseLanguage]` (e.g. `"en"`) after stripping the region code. A key like `"en-*"` is syntactically valid per the schema's `patternProperties` pattern but **will never match** — the `*` is treated as a literal character in the object key, and the runtime never constructs a key with `*` in it.

Options:
- **Document it clearly** in the schema description with a concrete example showing `"en": "en"` not `"en-*": "en"`.
- **Implement real wildcard matching**: after the exact-key lookup fails, scan `fallbackLocalesMap` keys for a `prefix-*` pattern that matches the input language.

The current schema `patternProperties` should either reject `"en-*"` style keys or the runtime should honour them.

### I2 — URL concatenation in `resList.forEach` produces double slashes when resources have a leading `/` (`src/templates/prefetch.mustache:90–99`)

```js
var fullPath = staticsFullPath;          // e.g. "https://cdn.example.com"
// ...
appendLink(fullPath + resource, ...);    // resource = "/main.js" → "https://cdn.example.com/main.js" ✓
                                         // but when dynamicContentPath = "https://cdn.example.com":
// fullPath = dynamicContentPath + '/'   // → "https://cdn.example.com/"
// href = "https://cdn.example.com/" + "localizations/fr.json"  ← double slash risk if path varies
```

The concatenation is fragile and varies depending on whether the resource has a leading slash. Use a proper URL join:

```js
function joinUrl(base, path) {
  return base.replace(/\/?$/, '') + '/' + path.replace(/^\/+/, '');
}
```

### I3 — `getResArray` silently drops asset groups without `installMode` (`src/index.ts:24–29`)

Angular's `ngsw-config.json` defaults `installMode` to `'prefetch'`, but the builder filters strictly on `=== 'prefetch'`. A group with no `installMode` in the generated `ngsw.json` would be silently skipped. A defensive default would be safer:

```ts
.filter((g) => (g.installMode ?? 'prefetch') === 'prefetch')
```

### I4 — No deduplication of resources across asset groups (`src/index.ts:24–29`)

If the same URL appears in multiple `installMode: 'prefetch'` groups, `getResArray` emits it twice, resulting in duplicate `<link rel="prefetch">` tags. Wrap the result in `[...new Set(resArray)]`.

### I5 — `computeSwJsonFolderPath` contains an unreachable branch (`src/index.ts:66–68`)

The `{ base, browser }` object path (lines 66–68) is unreachable for all known Angular builders because `@angular/build:application` and `@nx/angular:application` are already handled by the string branch on lines 61–63. The dead branch adds confusion without adding coverage. It should either be removed or the string branch condition narrowed so the object branch can actually fire.
