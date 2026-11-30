# PhotoFrontEnd — agent entry point

Public portfolio and photo admin. **React 18.2 · TypeScript 4.9.3 · Vite 6 · Vitest · Tailwind 3.**
Read `$KB/Platform/Projects/photography.md` first: it is the state of record. This file is only the
repo-local contract; the factory doctrine is `$KB/Platform/AGENT_FACTORY.md`.

## Run

```bash
npm ci            # once per checkout; never copy node_modules between checkouts
npm run dev       # Vite on :5173; /api is proxied to the deployed backend
```

## Gate — must be 0 before a PR

```bash
npm run verify    # typecheck -> lint (0 errors; --max-warnings=3) -> test:cov (80/70) -> build
```

263 tests in 47 files, unit only. Ground truth is this repo, not the docs: React 18.2 on TS 4.9.3.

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
