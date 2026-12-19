# TD-234 - photography top safe area

Branch `fix/photo-top-safe-area`, worktree `~/worktrees/photofrontend/fix-photo-top-safe-area`,
based on `origin/main` (`2cf1170`, #121 merged). Debt row: `Platform/TECH_DEBT.md` TD-234.

## Problem

`index.html` ships `width=device-width, initial-scale=1.0` without `viewport-fit=cover`, so iOS
clamps the layout viewport to the safe area and `env(safe-area-inset-top)` resolves to `0`. The
fixed `NavBar` therefore starts at the notch on notched phones, and every page offset that clears
the nav (`pt-[110px]` ... `pt-[140px]`, `pt-32`) assumes an 80 px nav.

## Fix

| Item | Where | Fix |
| --- | --- | --- |
| Viewport opt-in | `index.html` | `viewport-fit=cover` on the viewport meta. |
| Nav sits under the notch | `src/components/NavBar.tsx` | `pt-[env(safe-area-inset-top)]` on the fixed nav; the 80 px row keeps its height. |
| Content offsets clear a taller nav | `HomePage`, `AdminPage` (x2), `AdminShell`, `RequireAdminSession`, `SoftwareEngineeringPage`, `SingleAlbumPage` | Each top padding becomes `calc(<old>+env(safe-area-inset-top))`, so the clearance over the nav is unchanged when the inset is non-zero and identical when it is 0. |
| Sticky admin columns / upload banner | `AlbumsPage`, `LibraryPage`, `PhotosPage`, `UploadProgressBanner` | Same `env()` added to their sticky `top` so they stay below the nav. |
| Standalone POC header | `src/pages/poc/LightTablePoc.tsx` | `paddingTop: max(1rem, env(safe-area-inset-top))`, matching the file's existing env() pattern for the viewer chrome. |

The `ImageModal` and series viewer already reserve `env(safe-area-inset-top)`; they are unchanged.

## Proof

- `npm run verify` (format:check, typecheck, lint, test:cov, build, secret scan), thresholds untouched.
- Browser gate: Playwright/Chromium with CDP `Emulation.setSafeAreaInsetsOverride` (top 47 px),
  390 and 1440, screenshots opened; nav padding reads 47 px, every nav child starts at or below
  47 px, no horizontal overflow, no console errors; non-notched runs keep padding 0 and the old
  geometry.
