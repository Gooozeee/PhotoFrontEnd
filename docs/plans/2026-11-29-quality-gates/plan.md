# F-01 — quality gates for PhotoFrontEnd

**Date:** 2026-11-29
**Branch:** `chore/quality-gates` (worktree `~/worktrees/photofrontend/quality-gates`)
**Ticket:** `$KB/Platform/FACTORY_HANDOVER.md` §3 F-01 (T1)
**Doctrine:** `$KB/Platform/AGENT_FACTORY.md` §5 gates, §6 review contract, §7 git

## Goal

`npm run verify` exists, is green today, and fails when typecheck, lint, coverage or
build breaks — locally and on every pull request.

## Measured baseline before any change

| Command | Exit | Output |
|---|---|---|
| `npx tsc --noEmit` | 0 | no output |
| `npx vitest run` | 0 | 45 files, 261 tests passed |
| `npx vitest run --coverage` | 0 | 86.45 lines / 77.18 branches / 71.19 functions / 86.45 statements |
| `npm run build` | 0 | built in ~3.9 s, one 650 kB chunk warning |
| lint | — | no ESLint: no config, no dependency, no script |

The coverage figure that matters is the one measured on a tree **without** `dist/`: Vitest's
v8 provider runs with `all: true`, so a leftover build output was being counted as uncovered
source. With `dist/` present the same 261 tests reported 84.94 / 77.14 / 70.99. Slice 3
excludes `dist/` and `coverage/`, which is why the numbers here differ from the ticket's
table and from the first draft of this plan; see *Review rounds*.

The handover described "React 19"; the repo is React 18.2 / TypeScript 4.9.3. Not a gate
concern, recorded so the next agent does not chase the discrepancy.

## Slices

### Slice 1 — ESLint 9 flat config and the `lint` script

Files: `eslint.config.js` (new), `package.json`.

- `@eslint/js` recommended, `typescript-eslint` recommended, `eslint-plugin-jsx-a11y`
  recommended, and the **full** `eslint-plugin-react-hooks` v7 recommended set (16 rules,
  including the compiler rules), plus `react-refresh/only-export-components`.
- Ignores `dist`, `coverage`, `node_modules`; browser globals for `src/**`, Node globals for
  `*.config.*`, browser + vitest globals for test files; `eslint-config-prettier` last.
- Adoption rule applied against every recommended rule at default severity: 48 errors and 4
  warnings across 23 of 109 files. All of them sit in components or tests, which F-01 forbids
  editing, so each failing rule becomes `warn` with a `TECH_DEBT` row and its count
  (TD-26…TD-30, TD-32). Every rule the tree already passed stays `error`.
- `lint` is `eslint . --max-warnings=52`: day one is green, the 53rd warning fails the gate.
  The ceiling ratchets down with the TD rows; it is not a permanent allowance.

Proof: `npm run lint` → 0 (0 errors / 52 warnings, 109 files); one extra `no-explicit-any`
violation → 1 (`ESLint found too many warnings (maximum: 52)`).

### Slice 2 — Prettier config and scripts (no reformat)

Files: `.prettierrc`, `.prettierignore`, `package.json`.

`format` and `format:check` exist; `verify` does not call them, because the ticket forbids
reformatting the tree in this ticket (96 files currently differ). TD-31 tracks flipping
`format:check` into `verify` after one formatting-only PR.

### Slice 3 — coverage thresholds

Files: `vitest.config.ts`.

`lines: 80`, `branches: 70`, `functions: 70`, `statements: 80`, with a comment naming the
measured baseline, and `dist/**` + `coverage/**` added to `exclude` so the gate reports the
same number whether or not a build ran first.

Proof: `npm run test:cov` → 0 at 86.45 / 77.18 / 71.19 / 86.45, identical before and after
`npm run build`; forced run at `--coverage.thresholds.lines=99` → 1 with
`Coverage for lines (86.45%) does not meet global threshold (99%)`.

### Slice 4 — CI

Files: `.github/workflows/quality.yml` (new).

`pull_request` to `main` + `workflow_dispatch`, Node 24, `npm ci --ignore-scripts`, then
typecheck → lint → test:cov → build. Actions pinned to the same SHAs the existing Azure
workflow already uses. `persist-credentials: false`, no deploy, no secrets,
`permissions: contents: read`, `concurrency` cancels superseded runs. The Azure Static Web
Apps workflow is untouched.

### Slice 5 — evidence

Files: `docs/plans/2026-11-29-quality-gates/{plan,evidence}.md`.

## Review rounds

Round 1 (independent reviewers, separate sessions): one `changes-requested`, one `pass with
follow-ups`. Fixed here, before the branch was pushed:

1. **P1 — coverage counted `dist/`.** Same commit, same tests: 86.45 on a clean tree,
   84.94 after a build. `verify` was not idempotent and CI was more lenient than a
   developer's second run. Fixed by excluding `dist/**` and `coverage/**`; both numbers above
   are now 86.45.
2. **P1 — `lint` had no warning ceiling**, so a new `any` or unused variable passed. Fixed
   with `--max-warnings=52` and the negative proof above.
3. **P1 — the security hardening was not committed** while the evidence described it. Fixed
   in the second commit.
4. **P2 — the config ran 2 of the plugin's 16 recommended hook rules.** Fixed by spreading
   the full recommended set and baselining the three that fail (TD-32).
5. **P2 — evidence claimed TECH_DEBT rows that did not exist.** TD-32…TD-39 now exist.

## Risks and rollback

- **Risk:** TypeScript 4.9.3 is below the range typescript-eslint v8 tests against. It
  parses and lints this tree with no complaints; a future TS upgrade removes the concern.
- **Risk:** 52 baseline warnings could be read as "green means clean". The ceiling, the TD
  counts and the per-rule `warn` make the debt visible; a new violation of a rule that
  passes today is an error.
- **Rollback:** revert the commits on the branch. Nothing in `src/`, `public/` or the Azure
  workflow changes, so the site and the deploy are unaffected either way.

## Out of scope (kept out deliberately)

Formatting the tree, fixing lint findings, changing components or tests, touching the Azure
workflow, adding any dependency outside the approved list.
