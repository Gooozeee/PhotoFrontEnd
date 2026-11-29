# Node on an LTS line — engines, CI and the deploy build

**Date:** 2026-11-29
**Branch:** `chore/node-lts`
**Ticket:** TD-33 in `$KB/Platform/TECH_DEBT.md`

## Problem

Three places decided the Node version and none agreed:

- `quality.yml` (the gate) ran **24**.
- The Azure PR job ran **20** (end-of-life upstream).
- The **deployed build** ran whatever Oryx picked, because `package.json` had no `engines`.

A dependency could therefore pass the gate on 24, break on 20, and deploy on a third version.

## Change

1. `package.json`: `"engines": { "node": ">=22" }`. Oryx reads this field, so the deployed
   build is pinned to a supported LTS line instead of guessing.
2. Azure Static Web Apps workflow: `node-version: '20'` → `'24'`, matching `quality.yml`.
3. `.nvmrc` with `24`, so a fresh checkout with nvm/fnm gets the same major as CI.
4. `package-lock.json`: engines metadata synced (`npm install --package-lock-only`).

Node 24 is the current LTS (v24.22.3 on the mini PC); `>=22` keeps the option of the 22 LTS
while excluding the EOL 20 line. Dependabot majors arrive one per PR, so a future Node 26
bump is still a human decision.

## Proof

| Command | Exit | Result |
|---|---|---|
| `node -v` | — | v24.22.3 |
| `npm ci --ignore-scripts` | 0 | 532 packages |
| `npm run verify` | 0 | typecheck, lint (3 warnings, ceiling 3), 263 tests, 86.42/77.8, build |

## Risk

Merging changes the deploy build's Node major for the first time. The Azure job rebuilds on
merge; if Oryx cannot satisfy `>=22`, the deploy fails and the previous deployment stays
live. Rollback: revert the commit (engines and workflow version) — no application code is
touched.

## Not in scope

`FinanceFrontEnd` and `PersonalBackEnd` Node/.NET versions; the KB has no Node runtime.
