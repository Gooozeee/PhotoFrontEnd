# PhotoFrontEnd - lightbox a11y and contrast (TD-223 P1 pair)

- Date: 2026-12-19
- Branch: `fix/photo-lightbox-a11y`, based on `origin/main` (`ef839fb`)
- Audit: `docs/audits/2026-12-19-photography-workflow-audit.md` in PersonalKnowledgeBase (TD-223)

## What changed

1. **Focus trap** - `src/pages/poc/LightTablePoc.tsx` (`SeriesViewer`)
   - `Tab`/`Shift+Tab` cycle inside the `aria-modal` dialog (`getFocusable` + wrap at both edges).
   - The dialog focuses its Close control on open; the trigger element is passed from
     `Print`/`MobilePrint` through `openSeries` (state, not a render-time ref read) and is
     re-focused on close.
   - Thumbnail buttons gained a `focus-visible` ring: the trap makes them keyboard-reachable and
     they had no visible focus state.
2. **Contrast** - `src/pages/poc/LightTablePoc.tsx` (cream section) and `src/components/Footer.tsx`
   - Cream side: `text-black/35` and `/45` (and the `/55` paragraph, measured 4.06) -> `text-black/60`.
   - Dark side: footer copyright row `text-white/30` -> `text-white/50`.
3. **P2 one-liners**
   - `src/components/ImageModal.tsx`: Esc calls `stopPropagation()` so the viewer consumes it and
     the search results overlay underneath stays open.
   - `src/pages/NotFoundPage.tsx`, `src/pages/UnderConstructionPage.tsx`: removed the page-level
     `NavBar` (Layout already renders one).

## Gates

| Command | Exit |
| --- | --- |
| `npm run verify` (format:check, typecheck, lint, test:cov, build, secret-scan) | 0 |

Coverage (v8, thresholds 80 lines / 70 branches / 70 functions / 80 statements):

```
All files  | 83.79 stmts | 72.23 branch | 82.44 funcs | 86.34 lines
Test Files 52 passed, Tests 428 passed
```

New tests: Tab cycles and focus restore (`LightTablePoc.test.tsx`), cream-side classes
(`LightTablePoc.test.tsx`), footer small print (`Footer.test.tsx`), Esc consumption
(`ImageModal.test.tsx`), single-nav assertions on both static pages.

## Browser evidence

Playwright (Chromium 1259) against Vite on `:5412`. The deployed archive API is currently down
(HTTP 500.30), so `/api/albums/published` and `/api/albums/*/photos` were fulfilled with local
fixtures matching the real response shapes; assets are the repo's own webp files.

- Focus trap at 390 and 1440: 15 Tabs stayed inside the dialog
  (`Close -> Go to frame 1 -> Go to frame 2 -> Close ...`), Shift+Tab stayed inside, and after
  Esc focus returned to `Open Landscapes series`; no background print was reachable.
- Contrast measured in the rendered page (computed color blended over its background):
  cream-side labels 5.33:1, footer copyright row 5.34:1 (was 2.26-4.06 and 2.60).
- No horizontal overflow at either width; 404 page renders exactly one `nav`.
- Console: no errors from the reviewed surfaces; `/api/photos/highlights` fails because the
  deployed backend is down (environmental, untouched by this change).

Screenshots (`/tmp/opencode/ui-review/shots/photo-a11y/`):
`poc-cream-390.png`, `poc-cream-1440.png`, `lightbox-390.png`, `lightbox-1440.png`,
`lightbox-focus-390.png`, `lightbox-focus-1440.png`, `footer-390.png`, `footer-1440.png`,
`404-390.png`, `404-1440.png`, `compare-404-before-main-5404-1440.png`,
`compare-404-after-worktree-5412-1440.png`.

## UI review (Impeccable, single-context)

Method: DEGRADED single-context run - this is a headless implementer subagent with no interactive
user, so Assessment A (design review) and B (detector) ran in this thread instead of isolated
sub-agents. Detector: `impeccable detect --json` on the changed files returned no findings.

- Critique: 29/40 (Good). Strongest: aesthetic/minimalism (4), image-first hierarchy.
  Weakest: error recovery (2 - a failed series image shows only the broken alt), help (2 - no key
  hint in the series viewer, arrows/Esc are undiscoverable).
- Audit: 16/20 (Good). Accessibility 3, Performance 4, Theming 2 (hard-coded hex palette is
  repo-wide and pre-existing), Responsive 3, Implementation integrity 4.

Strings read as a first-time user: "Selected work", "ALL IMAGES ↓", "Hover a print",
"FULL ARCHIVE", "1 / 2", "Close", "404 Page Not Found" / "Come back for more information".
"Hover a print" (and "Hover a print to pick it up. Click to open the sequence.") is wrong on touch -
already recorded as P3 in the audit and left here.

### P2 (recorded, not fixed)

- Series viewer at 390: bottom chrome reserves `pb-36`, so a 2-frame series renders the photo
  ~172 px tall on an 844 px viewport. The image is the product; consider less bottom padding or
  moving the counter into the top bar.
- Thumbnails expose the current frame only by opacity - no `aria-current`/`aria-pressed`.
- No swipe gesture on mobile (arrows and thumbnails only).

### P3 (recorded)

- Empty year paragraph when a series has no year.
- `Footer.tsx:17` "PRINTS AND COMMISSIONS" is `text-white/35` = 3.13:1, and
  `LightTablePoc.tsx` end-of-roll row is `text-white/30` - same contrast class, outside the
  lines the audit named; left for the next pass.
- Print metadata (`text-black/40`, `/45` at 11 px) is still below 4.5:1 on cream.

## Discovered

- JSDOM moves no focus on Tab, so the trap test asserts the edge transitions (last -> first,
  first -> last) rather than every intermediate step; the browser run above covers the cycle.
- `home` renders `LightTablePoc` without the Footer component; footer evidence was taken on the
  404 page.

## Follow-up round (review feedback: code APPROVE, UI PASS WITH NOTES)

Commit `8613ead` was the reviewed revision; this round builds on it.

1. **P2 footer contrast** - `Footer.tsx:17` "Prints and commissions" `text-white/35` -> `white/50`.
   Neighbouring small print checked: the copyright row is already `white/50` (5.34:1), the
   social links are `white/55` (~6.2:1). `Footer.test.tsx` asserts both small-print rows.
2. **P3 thumbnail state** - each frame button now has
   `aria-current={imageIndex === index ? 'true' : undefined}`; only the current frame carries it
   (verified in the browser: one `[aria-current]` in the dialog, on frame 1).
3. **P3 exit-animation trap** - `SeriesViewer` reads `useIsPresent()`: once the dialog starts its
   0.75 s exit the keydown handler returns early (no Tab trap) and focus is handed back to the
   trigger immediately instead of on unmount. Measured in Chromium: 100 ms after Esc the dialog is
   still mounted, focus is on `Open Landscapes series`, and Tab moves to the next page element
   (`Landscapes` link), not the fading Close button. The test asserts both: focus is back on the
   trigger and `Tab` is no longer `preventDefault`ed while the dialog is exiting.
4. **P2 pb-36 at 390 - left open, it is not a safe one-liner.** Measured at 390x844:
   the bottom chrome is 148 px tall (top 696, bottom 844) while the image reserves
   `padding-bottom: 144px`; the chrome already extends 4 px past the reservation, so trimming it
   would put controls over the photo. Moving the counter to the top bar does not shrink the chrome
   (the counter shares a row with the caption). This needs a layout decision, not a one-liner.

Still open (unchanged): no swipe gesture, "Hover a print" on touch, empty viewer year, print
metadata `text-black/40-45`, `LightTablePoc.tsx` end-of-roll row `white/30`, and the
`ArchiveState` contrast noted in the audit.

Gate after this round: `npm run verify` exit 0, 52 files / 428 tests,
coverage 86.34 lines / 72.29 branches / 82.44 functions / 83.81 statements (thresholds 80/70/70/80).
Browser screenshot: `/tmp/opencode/ui-review/shots/photo-a11y/lightbox-390-chrome.png`.
