# TD-234 top safe area - evidence

Branch `fix/photo-top-safe-area`, worktree `~/worktrees/photofrontend/fix-photo-top-safe-area`,
based on `origin/main` (`2cf1170`, #121 merged). Debt row: `Platform/TECH_DEBT.md` TD-234.
Plan: [plan.md](plan.md).

## Fixed

| Item | File | Change |
| --- | --- | --- |
| No viewport opt-in | `index.html` | `viewport-fit=cover` so iOS lets the page paint under the notch and `env(safe-area-inset-top)` becomes non-zero. |
| Nav starts at the notch | `src/components/NavBar.tsx` | `pt-[env(safe-area-inset-top)]` on the fixed nav; measured 47 px under a 47 px inset, 0 px without. |
| Page offsets assume an 80 px nav | `HomePage`, `AdminPage` x2, `AdminShell`, `RequireAdminSession`, `SoftwareEngineeringPage`, `SingleAlbumPage` | `pt-[calc(<old>+env(safe-area-inset-top))]`, so the clearance over the nav is unchanged when the inset is non-zero and byte-identical when it is 0. |
| Sticky admin columns and upload banner | `AlbumsPage`, `LibraryPage`, `PhotosPage`, `UploadProgressBanner` | Same `env()` added to their sticky `top`. |
| Standalone POC header under the notch | `src/pages/poc/LightTablePoc.tsx` | `paddingTop: max(1rem, env(safe-area-inset-top))`, the same pattern the viewer chrome in that file already uses. |
| Admin editor overlays with a 24 px top pad | `PhotosPage.tsx:954`, `PhotoEditorModal.tsx:35` | `pt-[max(1.5rem,env(safe-area-inset-top))]` (and `md:pt-[max(2.5rem,...)]`) so the dialog cannot start under the notch in a home-screen app; the previous `py-6 md:py-10` is split into `pb` + `pt`. |

`ImageModal` and the series viewer already reserved `env(safe-area-inset-top)` and are untouched.

## Gates (`npm run verify`, exit 0)

```
format:check 0 | typecheck 0 | lint 0 errors (2 warnings, ceiling 3) | test:cov 0 | build 0 | secret-scan clean (176 files)
54 test files, 448 tests passed
coverage: 84.14 stmts / 72.81 branches / 82.74 funcs / 86.71 lines
          (thresholds 80/70/70/80 - unchanged, ratchet untouched)
```

## Visual gate (Playwright/Chromium, 390 notched, 1440 notched, both plain)

Dev server `:4317` with dummy Supabase env; safe area emulated through CDP
`Emulation.setSafeAreaInsetsOverride` (top 47 px, bottom 34 px) - the mechanism TD-233's evidence
already used. Screenshots opened, in `/tmp/opencode/`:

- `safe-area-390-notched.png` - nav padding-top 47 px, nav row top 47, logo top 60, search top 68;
  no element inside the nav starts above 47 px; 0 px horizontal overflow; no console errors.
- `safe-area-390-notched-work.png` - same numbers on `/software`; hero copy starts at 175 px,
  below the 128 px nav.
- `safe-area-1440-notched.png` - same numbers at desktop width.
- `safe-area-390-plain.png`, `safe-area-1440-plain.png` - no override: padding-top 0 px, row top 0,
  logo top 13, search top 21 - the pre-change geometry, so nothing regressed.

## UI review - NavBar top safe area (`fix/photo-top-safe-area`)

⚠️ DEGRADED: single-context (the A/B sub-agent split was not run; detector and browser evidence
were collected in this session)

Verdict: **PASS**. Score 32/36 (Nielsen; Help and Documentation n/a) - Good.
Detector `impeccable detect --json --changed`: `[]`, 0 findings.

- What works: the inset band is painted by the nav's own background, so it reads as the status
  bar area rather than a gap; the 80 px row is untouched, so hierarchy at 390 and 1440 is
  unchanged; offsets grow with the inset instead of being retuned to magic numbers.
- P0/P1: none.
- P2: the search trigger is 38 px tall at 390 (pre-existing, below the 44 px touch floor).
- P3: the inset band has no hairline against the status bar; the nav's own border is enough.
- Audit: A11y 3, Performance 4, Theming 2 (hard-coded hex is the incumbent system), Responsive 4,
  Implementation integrity 4 -> 17/20 Good.

## Code review

Independent `review` subagent on the diff: **APPROVE WITH NOTES**, no blockers. It verified every
top offset in `src` was covered, that the Tailwind arbitrary values exist in the built CSS, and
that the non-notched case resolves to the old geometry. Its P2s: left/right landscape insets are
not reserved (out of TD-234's top-inset scope, follow-up); the two admin editor overlays with a
24 px top pad (fixed in the second revision); P3: this UI review is marked degraded.
