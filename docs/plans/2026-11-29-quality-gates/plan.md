# F-01 — quality gates for PhotoFrontEnd

**Date:** 2026-11-29
**Branch:** `chore/quality-gates` (worktree `~/worktrees/photofrontend/quality-gates`)
**Ticket:** `$KB/Platform/FACTORY_HANDOVER.md` §3 F-01 (T1)
**Doctrine:** `$KB/Platform/AGENT_FACTORY.md` §5 gates, §7 git

## Goal

`npm run verify` exists, is green today, and fails when typecheck, lint, coverage or
build breaks — locally and on every pull request.

## Measured baseline before any change

| Command | Exit | Output |
|---|---|---|
| `npx tsc --noEmit` | 0 | no output |
| `npx vitest run` | 0 | 45 files, 261 tests passed |
| `npx vitest run --coverage` | 0 | 84.94 lines / 77.14 branches / 70.99 functions / 84.94 statements |
| `npm run build` | 0 | built in ~3.9 s, one 650 kB chunk warning |
| lint | — | no ESLint: no config, no dependency, no script |

The handover described "React 19"; the repo is React 18.2 / TypeScript 4.9.3. Not a gate
concern, recorded so the next agent does not chase the discrepancy.

## Slices

### Slice 1 — ESLint 9 flat config and the `lint` script

Files: `eslint.config.js` (new), `package.json`.

- `@eslint/js` recommended, `typescript-eslint` recommended, `eslint-plugin-jsx-a11y`
  recommended, `eslint-plugin-react-hooks` (`rules-of-hooks` error, `exhaustive-deps`
  warn), `eslint-plugin-react-refresh` (`only-export-components`, warn).
- Ignores `dist`, `coverage`, `node_modules`.
- Browser globals for `src/**`, Node globals for `*.config.*` and `eslint.config.js`,
  browser + vitest globals for test files.
- `eslint-config-prettier` last so formatting is Prettier's job only.
- Adoption rule applied: a probe run of every rule found 30 errors in 14 files. All of
  them sit in components or tests, and F-01 forbids editing either, so each failing rule
  is `warn` plus a `TECH_DEBT` row (TD-26…TD-30) with its count. Every rule the tree
  already passed stays `error`.
- `lint` is `eslint .`, not `eslint . --max-warnings=0`: the 34 baselined warnings would
  make that red on day one, which the ticket explicitly calls a bad gate. Errors fail;
  warnings are counted debt.

Proof: `npm run lint` → 0, 0 errors / 34 warnings over 109 files.

### Slice 2 — Prettier config and scripts (no reformat)

Files: `.prettierrc`, `.prettierignore`, `package.json`.

`format` and `format:check` exist; `verify` does not call them, because the ticket forbids
reformatting the tree in this ticket (96 files currently differ). TD-31 tracks flipping
`format:check` into `verify` after one formatting-only PR.

### Slice 3 — coverage thresholds

Files: `vitest.config.ts`.

`lines: 80`, `branches: 70`, `functions: 70`, `statements: 80`, with a comment naming the
measured baseline. Today: 84.94 / 77.14 / 70.99 / 84.94 — margin on every metric.

Proof: `npm run test:cov` → 0; forced run at `--coverage.thresholds.lines=99` → 1 with
`Coverage for lines (84.94%) does not meet global threshold (99%)`.

### Slice 4 — CI

Files: `.github/workflows/quality.yml` (new).

`pull_request` to `main` + `workflow_dispatch`, Node 24, `npm ci`, then typecheck → lint →
test:cov → build. Actions pinned to the same SHAs the existing Azure workflow already uses.
No deploy, no secrets, `permissions: contents: read`, `concurrency` cancels superseded
runs. The Azure Static Web Apps workflow is untouched.

### Slice 5 — evidence

Files: `docs/plans/2026-11-29-quality-gates/{plan,evidence}.md`.

## Risks and rollback

- **Risk:** TypeScript 4.9.3 is below the range typescript-eslint v8 tests against. It
  parses and lints this tree with no complaints; a future TS upgrade removes the concern.
- **Risk:** 34 baseline warnings could be read as "green means clean". The TD rows carry
  counts, and a new violation of a rule that today passes is an error, not a warning.
- **Rollback:** revert the commit. Nothing in `src/`, `public/` or the Azure workflow
  changes, so the site and deploy are unaffected either way.

## Out of scope (kept out deliberately)

Formatting the tree, fixing lint findings, changing components or tests, touching the
Azure workflow, adding any dependency outside the approved list.
