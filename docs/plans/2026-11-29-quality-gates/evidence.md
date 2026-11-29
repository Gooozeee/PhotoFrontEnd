# F-01 evidence — quality gates

**Date:** 2026-11-29
**Machine:** mini PC, Ubuntu, Node v24.22.3 (user-level, `~/.local/lib/node`), npm 11.19.1
**Checkout:** `~/worktrees/photofrontend/quality-gates`, branch `chore/quality-gates`,
base `origin/main` @ `bfeee94`, commits `809d7d4` + the hardening commit

Every row is a command that was actually run in that worktree. Exit codes are the shell's.

## Acceptance criterion 1 — scripts exist and pass

```
npm run typecheck   exit 0
npm run lint        exit 0
npm run test:cov    exit 0
npm run build       exit 0
```

Explicit chain, as written in the ticket:

```
$ npm run typecheck && npm run lint && npm run test:cov && npm run build
exit 0
```

`npm run verify` runs exactly that chain:

```
$ npm run verify
 Test Files  45 passed (45)
      Tests  261 passed (261)
All files          |   86.45 |    77.18 |    71.19 |   86.45 |
✓ built in 1.91s
exit 0
```

## Acceptance criterion 2 — ESLint 9 flat config

Probe with **every** recommended rule at its default severity (js, typescript-eslint,
jsx-a11y, the plugin's full react-hooks recommended set, react-refresh):

```
$ npx eslint . -c eslint.probe.config.mjs
exit 1
48 errors, 4 warnings, in 23 of 109 files
```

Findings by rule, which is what the adoption rule keyed on:

| Rule | Count | Decision |
|---|---|---|
| `@typescript-eslint/no-unused-vars` | 13 | warn, TD-26 |
| `@typescript-eslint/no-explicit-any` | 6 | warn, TD-27 |
| `react-refresh/only-export-components` | 4 | warn, TD-28 |
| `jsx-a11y/no-autofocus` | 3 | warn, TD-29 |
| `jsx-a11y/click-events-have-key-events` | 2 | warn, TD-29 |
| `jsx-a11y/no-noninteractive-element-interactions` | 1 | warn, TD-29 |
| `jsx-a11y/img-redundant-alt` | 1 | warn, TD-29 |
| `react-hooks/exhaustive-deps` | 4 | already warn by config, TD-30 |
| `react-hooks/set-state-in-effect` | 13 | warn, TD-32 |
| `react-hooks/preserve-manual-memoization` | 4 | warn, TD-32 |
| `react-hooks/immutability` | 1 | warn, TD-32 |

Every finding sits in a component or a test; F-01 forbids editing both, so nothing was
"fixed" to make the gate look green.

Committed config:

```
$ npx eslint .
exit 0
0 errors, 52 warnings, 109 files
```

Lint fails on a violation of a rule that today passes:

```
$ printf 'const x = 1;\ndebugger;\nexport default x;\n' > src/gate-probe.ts
$ npx eslint src/gate-probe.ts
  2:1  error  Unexpected 'debugger' statement  no-debugger
exit 1
```

Lint also fails on a new instance of a **baselined** rule — the warning ceiling is the guard:

```
$ printf 'export const f = (x: any) => x;\n' > src/gate-probe.ts
$ npm run lint
✖ 53 problems (0 errors, 53 warnings)
ESLint found too many warnings (maximum: 52).
exit 1
```

Ticket proof command, run and recorded verbatim:

```
$ npx eslint . --max-warnings=0
✖ 52 problems (0 errors, 52 warnings)
ESLint found too many warnings (maximum: 0).
exit 1
```

`--max-warnings=0` and the ticket's own adoption rule ("violated rules start as `warn`")
cannot both hold on day one. The committed gate is `eslint . --max-warnings=52`: identical to
`--max-warnings=0` for growth, green for the baseline, and the number ratchets down with
TD-26…TD-30 and TD-32. **This is the one line the owner is asked to confirm.**

## Acceptance criterion 3 — Prettier config and scripts

```
$ npx prettier --version
3.10.1

$ npm run format:check
[warn] Code style issues found in 96 files. Run Prettier with --write to fix.
exit 1
```

Red on purpose: the ticket forbids reformatting the existing tree here. `format:check` is
not part of `verify` yet; TD-31 records the follow-up PR that runs `npm run format` once and
then adds the check to the gate.

## Acceptance criterion 4 — coverage thresholds

```
$ rm -rf dist coverage && npx vitest run --coverage
 Test Files  45 passed (45)
      Tests  261 passed (261)
All files          |   86.45 |    77.18 |    71.19 |   86.45 |
exit 0
```

(columns: statements | branches | functions | lines)

Same command after `npm run build` reports the same row — the gate is no longer sensitive to
build history:

```
$ npm run build && npx vitest run --coverage
All files          |   86.45 |    77.18 |    71.19 |   86.45 |
exit 0
```

Thresholds enforce, proved negatively without editing the config:

```
$ npx vitest run --coverage --coverage.thresholds.lines=99
ERROR: Coverage for lines (86.45%) does not meet global threshold (99%)
exit 1
```

The acceptance criterion says `test:cov` "prints the thresholds being enforced". It prints
the coverage table and the enforced values only on breach; the negative run above is the
stronger proof, so that wording is met in substance rather than literally.

## Acceptance criterion 5 — CI workflow

`.github/workflows/quality.yml` committed: `pull_request` on `main` and
`workflow_dispatch`; Node 24; `npm ci --ignore-scripts`; typecheck → lint → test:cov →
build; `persist-credentials: false`; no deploy; the Azure workflow untouched.

Clean-tree CI simulation (`rm -rf node_modules dist coverage`, then the four steps) exits 0
on every step.

`act` was not used (not required by the ticket, and not installed on this machine), so the
workflow itself is proven by inspection and by the four steps passing with the same Node
major from a clean install.

## Acceptance criterion 6 — this directory

`plan.md` and `evidence.md` in `docs/plans/2026-11-29-quality-gates/`.

## Full change set

```
 M package.json          scripts: typecheck, lint (--max-warnings=52), test:cov,
                         format, format:check, verify
 M package-lock.json     the nine approved devDependencies
 M vitest.config.ts      coverage thresholds + dist/coverage excluded
?? eslint.config.js      ESLint 9 flat config
?? .prettierrc           Prettier config
?? .prettierignore       Prettier ignore list
?? .github/workflows/quality.yml
?? docs/plans/2026-11-29-quality-gates/{plan,evidence}.md
```

No file under `src/`, `public/`, or `.github/workflows/azure-*` was modified.

## Environment note (not part of the ticket)

Node was not installed on this machine at session start (`node: command not found`). Node
v24.22.3 was installed user-level, tarball checksum-verified against
`nodejs.org/dist/latest-v24.x/SHASUMS256.txt`, unpacked to `~/.local/lib/node-v24.22.3-linux-x64`,
and exposed through `~/.local/bin/{node,npm,npx}` — which `~/.bashrc` already puts on
`PATH`. No `sudo`, no system package, no root-owned files.

Install-script proof for the CI step:

```
$ rm -rf node_modules && npm ci --ignore-scripts
added 532 packages in 2s
$ npm run verify
exit 0
$ npm ci --offline
added 532 packages, 0 vulnerabilities
exit 0
```

## Security review follow-ups (29 Nov 2026)

Verdict: **pass with follow-ups**, no P0/P1. Supply chain verified: 158 added lockfile
entries all reachable, 532 packages with registry signatures, no new install scripts, the
`npm audit` totals identical before and after (21 pre-existing advisories, none from the new
dependencies), no secrets, no expression interpolation into a shell, `contents: read`.

Adopted in this branch:

- `actions/checkout` with `persist-credentials: false`, so a PR-supplied install script
  cannot read the job token out of `.git/config`.
- `npm ci --ignore-scripts` instead of `npm ci`, proved green from a clean tree (above).

Deferred, one `TECH_DEBT` row each (TD-33…TD-39), because each changes the deploy, needs a
GitHub setting, or widens F-01:

- Node 20 in the Azure workflow vs Node 24 here, and no `engines` field.
- The gate's own definition files can be edited by the PR they gate (no CODEOWNERS, no
  branch protection on the free plan, TD-18).
- The Azure `test_job` now duplicates this gate on every PR.
- No Dependabot entry to refresh the pinned action SHAs.
- ESLint 9 is end-of-life upstream; the ticket pinned 9.
- `typecheck` covers `src/` only; the config files in `tsconfig.node.json` are never built.
- `quality.yml` has no `push` to `main`, so `main` is unverified after a merge.
