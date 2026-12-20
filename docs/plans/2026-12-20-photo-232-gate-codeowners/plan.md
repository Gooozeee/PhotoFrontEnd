# PHOTO-232 - CODEOWNERS on the gate files

Branch `chore/gate-codeowners`, worktree `~/Dev/worktrees/PhotoFrontEnd/gate-codeowners`,
based on `origin/main` (`2fb0623`, #122 merged). Queue row PHOTO-232; debt rows
`Platform/TECH_DEBT.md` TD-34, TD-136, TD-137.

## Problem

TD-34: the gate is defined by files the same PR can edit (`quality.yml`,
`eslint.config.js`, `vitest.config.ts`, `package.json`), and no `.github/CODEOWNERS`
exists. Server-side protection needs a paid plan (TD-18), so a PR can weaken the gate
and still show green.

TD-136 and TD-137 were the other two rows on the ticket. Both are already fixed on
`main`, by PRs merged after the rows were written:

- TD-136: `scripts/secret-scan.mjs` is formatted and `quality.yml` runs `format:check`
  (#116, `0ca14ad`).
- TD-137: `quality.yml` re-resolves the dependency tree the way the deploy does with
  `npm install --package-lock-only --dry-run` after `npm ci` (#109, `e5269a1`).

`npm run verify` on `main` exits 0, so the second acceptance criterion holds; the
remaining work is the CODEOWNERS file.

## Fix

Add `.github/CODEOWNERS` naming `@Gooozeee` for the four gate paths TD-34 lists plus
the CODEOWNERS file itself, so the ownership list cannot be edited without the owner.

Also owned: `.github/workflows/dependabot-auto-merge.yml` (reviewer P3), because it
holds `contents: write` and squash-merges Dependabot PRs once checks are green - an
edit there acts on the gate's result.

Deliberately not included: `package-lock.json`, `tsconfig.json`, `vite.config.ts` and
`scripts/secret-scan.mjs`. TD-34 names the four paths; these are gate-adjacent and
widening the list is a separate decision (the lockfile churns on every Dependabot PR
by design). Noted for the queue.

## Proof

- `npm run verify` in the worktree (format:check, typecheck, lint, test:cov, build,
  secret scan), thresholds untouched.
- `git diff --stat origin/main` shows only the CODEOWNERS file and this plan.
- CODEOWNERS syntax check: no GitHub-side validator runs locally; the pattern set is
  verified against `git ls-files` so every path matches an existing file.
