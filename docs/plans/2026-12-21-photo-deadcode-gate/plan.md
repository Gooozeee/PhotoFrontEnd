# Plan - PhotoFrontEnd dead-code gate (PHOTO-133 slice 2, owner ask 13)

## Goal

Fail the gate on dead code: an unused file, export, type or dependency.

## Decision: knip, not a hand-written import resolver

`knip` understands Vite + TypeScript + Vitest without a custom resolver, and FinanceFrontEnd
already gates on it (`apps/finance/knip.json`), so the team has one dead-code tool, not two.
The only configuration it needs here is the entry set (`index.html` by default, `src/main.tsx`,
the tests and the setup file, `scripts/*.mjs`) and the `actionlint` binary that CI installs
outside npm.

## Slices

1. `knip` as a devDependency, `knip.jsonc`, a `deadcode` script, wired into `verify` and the
   Quality gates workflow after lint.
2. Baseline: fix every real finding; no allowance is needed (the baseline is clean).
3. Prove: a planted orphan file fails `npm run deadcode` (exit 1); removing it passes (exit 0).
