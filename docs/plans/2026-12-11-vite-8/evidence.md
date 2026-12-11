# Vite 8 + @vitejs/plugin-react 6 — evidence

Date: 2026-12-11
Branch: `feat/vite-8` from `origin/main` @ `9f1ce1c` (React 19.3.1, react-router-dom 7.18.7)
Closes: PhotoFrontEnd #49; remaining half of OPS-6.
Environment: Node v24.22.3, npm 11.19.1, Linux x64.

## Dependency change

`package.json` (only these two lines moved):

```
-"@vitejs/plugin-react": "^5.2.0",     +"@vitejs/plugin-react": "^6.3.1",
-"vite": "^6.4.6",                     +"vite": "^8.4.2",
```

Resolved tree: `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `vitest@5.1.2` and
`@vitest/coverage-v8@5.1.2` unchanged and deduped on vite 8 (`vitest` peer allows `^8.0.0`).
`npm install` reported "added 6, removed 13, changed 4" — that is the rollup/esbuild → rolldown/
lightningcss swap and its native optional deps. No `--legacy-peer-deps`, `--force`,
`--ignore-scripts` or other override was used for the change itself. No other package was bumped.

## Config migration

- `vite.config.ts:12` — `publicDir: resolve(__dirname, 'public')` →
  `publicDir: resolve(import.meta.dirname, 'public')`. Vite 8 warns that `__dirname` is unsupported
  by `configLoader: 'native'`, the planned future default; `engines` already require Node >=22, so
  `import.meta.dirname` is available. This was the only config change: `base`, `plugins: [react()]`,
  `server.proxy['/api']` and `publicDir` behaviour are untouched, there are no `esbuild`/`define`/
  `build` options in the config to migrate, and Tailwind runs through `postcss.config.js`
  unchanged. `vitest.config.ts` needed no change.

## Gates (clean `node_modules`)

```
$ rm -rf node_modules dist coverage && npm ci
NPM_CI_EXIT=0

$ npm run typecheck
TYPECHECK_EXIT=0
$ npm run lint
✖ 2 problems (0 errors, 2 warnings)          # pre-existing, --max-warnings=3
LINT_EXIT=0
$ npm run test:cov
TEST_COV_EXIT=0
$ npm run build
✓ built in 577ms
CHAIN_EXIT=0            # npm run typecheck && npm run lint && npm run test:cov && npm run build
```

Coverage before (origin/main, same clean install) / after:

| metric     | main             | feat/vite-8      |
|------------|------------------|------------------|
| statements | 83.74% (2978/3556) | 83.74% (2978/3556) |
| branches   | 72.26% (1996/2762) | 72.26% (1996/2762) |
| functions  | 82.35% (826/1003)  | 82.35% (826/1003)  |
| lines      | 86.29% (2726/3159) | 86.27% (2729/3163) |

Statements, branches and functions are identical. Line coverage moves 86.29 → 86.27 because the oxc
transform emits source maps that place the same 3556 statements on 3163 lines instead of 3159
(3 of the 4 extra lines are covered); per-file statement counts are identical. The 4 thresholds in
`vitest.config.ts` (80/70/70/80) are unchanged and met.

## Build: rollup+esbuild (main) vs rolldown+lightningcss (branch)

Three clean runs each, same machine, `rm -rf dist` before every run:

```
main:    built in 2.37s / 2.22s / 2.18s      (wall 2.62 / 2.46 / 2.41 s)
branch:  built in 626ms / 634ms / 612ms       (wall 0.83 / 0.84 / 0.81 s)
```

Three biggest emitted files, both sides (webp assets are public files copied verbatim and identical):

| size (B) | main | branch |
|---|---|---|
| 829069 → 809368 | `assets/index-Dj8-1xcy.js` | `assets/index-DHBmo2K9.js` |
| 454332 / 454332 | `assets/Tollymore Forest Park River 2021-*.webp` | same |
| 399570 / 399570 | `assets/Gleno Waterfall 2021-*.webp` | same |

Entry chunks: JS 829.07 kB (gzip 239.70) → 809.36 kB (gzip 230.03); CSS 49.59 kB (gzip 9.24) →
47.32 kB (gzip 9.13). `dist/` total is 8.1 MB on both.

## Dev server and proxy (Vite 8.4.2)

```
$ VITE_API_PROXY_TARGET=http://127.0.0.1:5198 vite --port 5199 --strictPort
VITE v8.4.2  ready in 178 ms
dev / status: 200
proxy /api/ping-test status=200 size=7
echo server saw: GET /api/ping-test host=127.0.0.1:5198
```

`VITE_API_PROXY_TARGET` was pointed at a local echo server so no real API body was printed; the
request left the dev server through the unchanged `/api` proxy. The pre-migration run also produced
the `__dirname` config-loader warning that `vite.config.ts:12` now fixes.

## Preview / runtime check of `dist/`

```
$ vite preview --port 4179   (127 ms startup)
/                 status=200 bytes=488 type=text/html
/software         status=200 bytes=488 type=text/html
/construction     status=200 bytes=488 type=text/html
/admin            status=200 bytes=488 type=text/html
/assets/index-DHBmo2K9.js status=200 bytes=809368 type=text/javascript
```

All four routes return the 488-byte `index.html` (SPA history fallback) and the hashed entry loads
from `/assets` — `base: '/'` and the asset URLs are correct. `dist/GearWhite.png` and
`dist/staticwebapp.config.json` are copied, so `publicDir` still resolves.

## Install-path checks

```
$ npm install --package-lock-only --dry-run --no-audit --no-fund   # quality.yml lockfile guard, TD-137
LOCK_GUARD_EXIT=0
$ rm -rf node_modules && npm ci --ignore-scripts && npm run build  # exact CI install
CI_STYLE_NPM_CI_EXIT=0
BUILD_AFTER_IGNORE_SCRIPTS_EXIT=0   # rolldown + lightningcss native optional deps need no postinstall
```

`npm run verify` still stops at `format:check` on `scripts/secret-scan.mjs` (TD-136, reproduces on
`main`). `npx prettier --check vite.config.ts package.json` → 0, so this branch adds no formatting
debt.

## Rolldown-specific notes

- The chunk-size warning now points at `build.rolldownOptions.output.codeSplitting`. The config has
  no `manualChunks`, so nothing changed behaviour; the 500 kB warning is the same single-chunk
  situation as before (the app is not code-split).
- New build diagnostic `INEFFECTIVE_DYNAMIC_IMPORT`: `src/pages/poc/LightTablePoc.tsx` is both
  dynamically imported (`App.tsx`) and statically imported (`HomePage.tsx`). Pre-existing, surfaced
  by rolldown; left alone as out of scope.
- CSS is now minified by lightningcss rather than esbuild (2.3 kB smaller, gzip 0.11 kB smaller);
  no CSS output differences were observed in the routes above.

## Files changed

- `package.json`, `package-lock.json` (bumps above)
- `vite.config.ts:12` (`__dirname` → `import.meta.dirname`)
- `docs/plans/2026-12-11-vite-8/evidence.md` (this file)
