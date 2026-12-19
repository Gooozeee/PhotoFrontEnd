# TD-233 carried P3s - evidence

Branch `fix/photo-carried-p3s`, worktree `~/worktrees/photofrontend/fix-photo-carried-p3s`,
based on `origin/main` (`6d4d3cf`, #120 merged). Debt row: `Platform/TECH_DEBT.md` TD-233.
Plan: [plan.md](plan.md).

## Fixed

| Item | File | Change |
| --- | --- | --- |
| Counter format differs between collections | `src/utils/formatImageCounter.ts` (new), `LightTablePoc.tsx`, `ImageModal.tsx`, `SingleAlbumImage.tsx` | One shared `formatImageCounter(current, total)` -> zero-padded `01 / 03`; the series viewer, the album lightbox and the print caption now read the same. |
| Hard `pb-28` against the safe area | `LightTablePoc.tsx` series viewer image | `pb-[calc(7rem+env(safe-area-inset-bottom))]`; `md:p-8` still wins on desktop (compiled CSS checked: the calc at byte 24621, the media query at 45437). |
| Admin nav touch targets ~36 px | `src/pages/admin/AdminShell.tsx` | `inline-flex min-h-11 items-center` on all five nav links -> 44 px. |

Tests: `formatImageCounter.test.ts` (new); `LightTablePoc.test.tsx` now asserts the
padded labels (`01 / 03`, `02 / 03`, `03 / 03`) at every counter assertion.

## Gates (`npm run verify`, exit 0)

```
format:check 0 | typecheck 0 | lint 0 | test:cov 0 | build 0 | secret-scan clean (174 files)
54 test files, 448 tests passed
coverage: 84.14 stmts / 72.81 branches / 82.74 funcs / 86.71 lines
          (thresholds 80/70/70/80 - unchanged, ratchet untouched)
```

## Visual gate (Playwright/Chromium, 390 notched and 1440)

Dev server `:5415` with dummy Supabase env; the archive API is mocked in the script.
Safe area emulated through CDP `Emulation.setSafeAreaInsetsOverride` (top 59 / bottom 34);
`env(safe-area-inset-bottom)` reads 34 px in the page. Screenshots opened, in
`/tmp/opencode/ui-td233/shots/`:

- `lighttable-viewer-390.png`, `lighttable-viewer-390-next.png` - counter `01 / 03` then
  `02 / 03`; image reserves 146 px at the bottom, the bottom chrome is 134 px tall, so the
  chrome sits inside the reserve instead of over the photo (previously 112 px reserved).
- `admin-nav-390.png`, `admin-nav-1440.png` - the five nav links measure 44 px tall at both
  widths (Library, Upload, Albums, Photos, AI Metadata); at 390 they wrap to two rows.
- `lighttable-viewer-1440.png` - counter `01 / 03`, image padding 32 px (`md:p-8`).

No console errors, no failed requests, no sideways overflow
(`scrollWidth === innerWidth === 390`).

## UI review (Impeccable critique + audit)

Method: dual-agent critique (A: design review subagent, B: detector + browser evidence
subagent), synthesized here.

**Critique: PASS WITH NOTES, 29/40 (Good).** Strengths: the counter fix is systemic (one
util, three surfaces, unit-tested); the safe-area reserve is derived from the chrome it
protects; the touch target joins the existing `min-h-11` convention. No P0/P1.
Lowest heuristics are pre-existing: error recovery (2) and help (2) - the series viewer has
no per-image error fallback and no swipe hint at 390.

**Audit: PASS, 17/20 (Good).** Accessibility 3 (focus trap, `aria-modal`, alt text, 44 px
targets, focus restored; no explicit focus ring on the admin links), performance 3,
theming 3 (the app's raw-hex house style), responsive 4, implementation integrity 4.

Detector (`impeccable detect --json --changed`): **0 findings**, exit 0.

Findings:
- **P2 dismissed** - broken third filmstrip thumbnail: a harness fixture artifact (the mock
  pointed at the wrong asset folder). Regenerated screenshots show all three thumbnails and
  no console error; no app change needed. The underlying idea (an `onError` fallback on the
  filmstrip thumbnail) is recorded as P3.
- **P2 reworded, not fixed** - `index.html` has no `viewport-fit=cover`, so on a real
  iPhone `env()` resolves to 0 and the reserve equals the old `pb-28`. Enabling it is
  app-wide: `NavBar` is `fixed top-0` without a safe-area top padding, so it needs its own
  change. Follow-up for the owner (see below).
- **P3 recorded** - top chrome has no matching `env(safe-area-inset-top)` reserve on the
  image (`pt-20` vs ~131 px chrome at inset 59); the `7rem` reserve is decoupled from the
  chrome's real height (a long caption could exceed it); admin nav links have no
  `focus-visible` ring; a single-image album tile shows `01 / 01` where its modal says
  "Photograph"; the LightTablePoc test rebuilds its expectation with the same `padStart`
  as the util.

## Code review

Independent review subagent: **APPROVE**. It confirmed the counter is 1-based at every
caller (no `00 / 03`), the `Photograph` fallback is unchanged, the arbitrary Tailwind value
compiles and `md:p-8` still wins, and `min-h-11` changes height only (nav wraps, no
overflow). Security checklist: no trust boundary crossed - numeric input only, no authz or
route change, no secrets, no injection sink, no new dependency or URL.

Its two P2s are handled above (viewport-fit recorded as a follow-up; the preview harness
files were removed before the commit) and its one P3 is recorded.

## Follow-up worth a TD row

`viewport-fit=cover` is not set, so iOS resolves every `env(safe-area-inset-*)` use
(`LightTablePoc`, `ImageModal`) to 0. Turning it on makes the existing reserves real but
also puts the fixed `NavBar` under the notch until it gets a safe-area top padding - one
small PR of its own.
