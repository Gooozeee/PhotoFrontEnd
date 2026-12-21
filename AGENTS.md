# PhotoFrontEnd — agent entry point

Public portfolio and photo admin. **React 19 · TypeScript 5.9 · Vite 8 · Vitest · Tailwind 3.**
Read `$KB/Platform/Projects/photography.md` first: it is the state of record. This file is only the
repo-local contract; the factory doctrine is `$KB/Platform/AGENT_FACTORY.md`.

## Run

```bash
npm ci            # once per checkout; never copy node_modules between checkouts
npm run dev       # Vite on :5173; /api is proxied to the deployed backend
```

## Gate — must be 0 before a PR

```bash
npm run verify    # typecheck -> lint (0 errors; --max-warnings=3) -> deadcode (knip) -> test:cov (80/70) -> build
```

Unit tests only. Ground truth is this repo, not the docs: stack versions live in `package.json`, test
counts in the `npm run test:cov` output (thresholds 80 lines / 70 branches).

## Where the work is written

`docs/plans/<YYYY-MM-DD>-<slug>/{plan,evidence}.md`, committed before the code. Evidence is commands
and exit codes, not prose.

## Do not touch

- `.github/workflows/azure-*.yml` (deploy) — owned by the owner.
- The gate's own files (`eslint.config.js`, `vitest.config.ts`, `package.json` scripts) in the same PR
  that changes what they gate.
- Prettier formatting sweeps: configured, not enforced (TD-31).
- The three baselined lint warnings: do not raise the ceiling (TD-40).

## Branching

`chore/…`, `feat/…`, `fix/…` off `main`; one worktree per branch; PR into `main`; **merge deploys**.
