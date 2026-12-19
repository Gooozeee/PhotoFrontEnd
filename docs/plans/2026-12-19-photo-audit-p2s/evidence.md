# TD-223 remainder P2s - evidence

Branch `fix/photo-audit-p2s`, worktree `~/Dev/worktrees/photofrontend/fix-photo-audit-p2s`,
based on `origin/main` (`1a54f31`, lightbox a11y PR #118 merged).
Audit: `PersonalKnowledgeBase/docs/audits/2026-12-19-photography-workflow-audit.md`.

## Re-check on origin/main

- Esc in the search lightbox: **not true** - `ImageModal` consumes Escape with
  `stopPropagation()` before `NavBar`'s window listener (fixed in #118).
- Double NavBar: **not true** - `NotFoundPage` / `UnderConstructionPage` render only
  `WelcomeImage` + `Footer` (fixed in #118).

## Fixed

| Item | File | Change |
| --- | --- | --- |
| Scroll restoration | `src/components/Layout.tsx` | `scrollTo(0, 0)` on pathname change unless `useNavigationType()` is `POP`, so the back button keeps the browser's own restoration. Browser check: scrollY 2436 before opening an album from `#full-archive`, 0 after; POP back left the browser's restored position untouched. |
| Empty archive shown as an error | `src/pages/poc/useArchiveSeries.ts`, `LightTablePoc.tsx` | A successful empty response now sets `empty` instead of `error`; the page shows "No published albums yet. / New work appears here as soon as an album is published." A real failure still shows "Could not reach the archive." with Try again. |
| Admin nav missing links | `src/pages/admin/AdminShell.tsx` | Added Albums (`/admin/albums`) and Photos (`/admin/photos`) links, active-aware. |
| Set cover hover-only | `src/pages/admin/AlbumsPage.tsx` | `group-focus-within:opacity-100` + `focus-visible:opacity-100` with a visible focus ring; computed opacity 1 when focused at 1440 and 390. |

One test added per item (Layout, useArchiveSeries, LightTablePoc, AdminShell, AlbumsPage).

## Gates

```
npm run verify   exit 0   (format:check 0, typecheck 0, lint 0, test:cov 0, build 0,
                           secret-scan clean (172 files), actionlint not installed -> skipped)
npm run test:cov 52 files, 432 tests passed
coverage: 83.89 stmts / 72.46 branches / 82.45 funcs / 86.42 lines
          (thresholds 80/70/70/80 - unchanged, ratchet untouched)
```

## Visual gate (Impeccable, 390 and 1440)

Walked with Playwright (Chromium) against the Vite dev server on `:5414` with API routes
mocked. Screenshots saved and opened under `/tmp/opencode/ui-p2/shots/`:

- `empty-archive-1440.png`, `empty-archive-390.png` - empty archive reads as success, not a wake-up error.
- `admin-albums-1440.png`, `admin-albums-390.png` - nav shows Library, Upload, Albums, Photos, AI Metadata.
- `set-cover-focused-1440.png`, `set-cover-focused-390.png` - "Set cover" visible on focus.
- `album-top-1440.png` - album opens at the top after clicking from the full archive.

No console errors, no sideways overflow (`scrollWidth === innerWidth === 390`).

Detector (`impeccable detect` on the dev URLs): 10 hits, all on pre-existing surfaces
(`ArchiveState` loading eyebrow/message contrast, `AdminPage` login kicker/contrast).
Dismissed `hero-eyebrow-chip` and `pulsing-dot` as the site's deliberate identity and a
genuine loading indicator; the contrast hits pre-date this change and are out of this
slice's scope (recorded, not fixed here).

Copy read as a first-time user: "No published albums yet." names the state and the
follow-up sentence says when work will appear; "Albums"/"Photos" match the page titles;
"Set cover" names the action.

## Review round (code APPROVE, UI PASS WITH NOTES)

- P1 `ArchiveState.tsx:19` eyebrow -> `text-black/60`: measured 5.30:1 at 11 px on #E9E2D6.
- P2 `ArchiveState.tsx` message -> `text-black/65`: measured 6.33:1 at 14 px.
- P3 `AlbumsPage.tsx` "Set cover" -> `text-[11px] py-1.5`.
- POP scroll restoration left as is: the reviewer confirmed the back-button offset is a
  browser/loading clamp, not this diff; it goes to TD-223 as a follow-up.

`npm run verify` exit 0 again: 52 files, 432 tests, 86.42 lines / 72.46 branches.
Visual re-check: `/tmp/opencode/ui-p2/shots/empty-archive-1440-after-review.png`.
