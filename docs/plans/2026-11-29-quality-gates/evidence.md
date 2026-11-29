# F-01 evidence — quality gates

**Date:** 2026-11-29
**Machine:** mini PC, Ubuntu, Node v24.22.3 (user-level, `~/.local/lib/node`), npm 11.19.1
**Checkout:** `~/worktrees/photofrontend/quality-gates`, branch `chore/quality-gates`,
base `origin/main` @ `bfeee94`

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
exit 0
```

## Acceptance criterion 2 — ESLint 9 flat config

Fresh-install probe (every recommended rule at its default severity, before baselining):

```
$ npx eslint . -c <probe config>
exit 1
30 errors, 4 warnings, in 14 of 109 files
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

Every finding sits in a component or a test; F-01 forbids editing both, so nothing was
"fixed" to make the gate look green.

Committed config:

```
$ npx eslint .
exit 0
0 errors, 34 warnings, 109 files
```

Lint actually fails on a new violation:

```
$ printf 'const x = 1;\ndebugger;\nexport default x;\n' > src/gate-probe.ts
$ npx eslint src/gate-probe.ts
  2:1  error  Unexpected 'debugger' statement  no-debugger
exit 1
$ rm src/gate-probe.ts
```

Ticket proof command, run and recorded verbatim:

```
$ npx eslint . --max-warnings=0
✖ 34 problems (0 errors, 34 warnings)
ESLint found too many warnings (maximum: 0).
exit 1
```

The four warnings/counts above are the ticket's own adoption rule (baselined rules are
`warn`); `--max-warnings=0` and "baseline to warn" cannot both hold on day one. `npm run
lint` therefore fails on errors only. Changing it to `--max-warnings=0` is a one-line edit
once TD-26…TD-30 reach zero. **Owner decision, flagged in the PR.**

## Acceptance criterion 3 — Prettier config and scripts

```
$ npx prettier --version
3.10.1

$ npm run format:check
[warn] Code style issues found in 96 files. Run Prettier with --write to fix.
exit 1
```

Red on purpose: the ticket forbids reformatting the existing tree here. `format:check` is
not part of `verify` yet; TD-31 records the follow-up PR that runs `npm run format` once
and then adds the check to the gate.

## Acceptance criterion 4 — coverage thresholds

```
$ npm run test:cov
 Test Files  45 passed (45)
      Tests  261 passed (261)
 % Coverage report from v8
All files          |   84.94 |    77.14 |    70.99 |   84.94 |
exit 0
```

(columns: statements | branches | functions | lines)

Thresholds enforce, proved negatively without editing the config:

```
$ npx vitest run --coverage --coverage.thresholds.lines=99
ERROR: Coverage for lines (84.94%) does not meet global threshold (99%)
exit 1
```

## Acceptance criterion 5 — CI workflow

`.github/workflows/quality.yml` committed: `pull_request` on `main` and
`workflow_dispatch`; Node 24; `npm ci`; typecheck → lint → test:cov → build; no deploy; the
Azure workflow untouched (`git diff --stat` shows it is not in the change set).

`act` was not used (not required by the ticket, and not installed on this machine), so the
workflow is proven by inspection plus the fact that each of its four commands is a green
step above with the same Node major and a clean `npm ci`.

## Acceptance criterion 6 — this directory

`plan.md` and `evidence.md` in `docs/plans/2026-11-29-quality-gates/`.

## Full change set

```
 M package.json          scripts: typecheck, lint, test:cov, format, format:check, verify
 M package-lock.json     the nine approved devDependencies
 M vitest.config.ts      coverage thresholds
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
