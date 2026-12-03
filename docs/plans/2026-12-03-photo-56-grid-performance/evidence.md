# PHOTO-56 — evidence

**Date:** 2026-12-03
**Branch:** `feat/photo-56-grid-performance`
**Machine:** mini PC, Chrome (Playwright-core, headless, `/usr/bin/google-chrome`)
**Serving:** the worktree on `http://localhost:5181` (Vite dev server, API proxied to the
deployed backend); baseline `main` on `http://localhost:5182` for comparison.

## Gate

```text
$ npm run verify
EXIT 0
# rebased on origin/main d8c2d82 (photo-21 smart collections):
# the counts below are the final HEAD 3d9f4dd numbers.

prettier --check   clean
typecheck          clean
eslint             0 errors / 3 warnings  (the three baselined TD-40 findings)
tests              361 passed in 49 files
coverage           88.01 % lines / 79.91 % branches  (thresholds 80 / 70)
build              built in 2.05 s
```

New tests: `src/utils/albumColumns.test.ts` (explicit tier/max-width table, greedy
balance, prefix stability), `src/hooks/useAlbumViewportTier.test.ts`
(initial tier, all three subscriptions, breakpoint crossing, listener cleanup), plus
the page-level append-identity, skeleton-removal and 900 px prefetch tests and the
tile aspect/fallback/error tests.

## Real album (Malta, 38 photos, no synthetic data)

`/singleAlbum?album=Malta`, fresh browser context, 2.5 s after the heading paints.

| Viewport | Build | Images mounted | DOM nodes | Layout shift (CLS) |
|---|---|---|---|---|
| 390 × 844 | before | 26 | 238 | 0.0100 |
| 390 × 844 | after | 26 | 263 | 0.0102 |
| 1440 × 900 | before | 40 | 334 | 0.0093 |
| 1440 × 900 | after | 26 | 266 | 0.0092 |

The baseline mounted all 38 photos at 1440 because the 300 px sentinel was already in
view; the 900 px prefetch on the new layout keeps the first paint at 24 + the hero and
fetches the next page's *records* before the reader reaches the bottom (images stay
`loading="lazy"`). Shift is unchanged and is the hero type settling, not the tiles.

## Synthetic 1,000-photo library

Playwright intercepts `/api/albums/published` and `/api/albums/*/photos*` and serves one
album of 1,000 photos built from the real Malta records (same URLs and dimensions), so
only the layout behaviour differs. Viewport 1440 × 900, `reducedMotion: reduce`, then
ten scroll-to-bottom steps with 900 ms between.

| Measure | before (`main`) | after |
|---|---|---|
| Page requests | `offset=0,24,…,264` (12 pages) | `offset=0,24,…,240` (11 pages) |
| Photos rendered after 10 scrolls | 288 | 264 |
| Images mounted | 290 | 266 |
| DOM nodes | 2,086 | 2,186 |
| First 24 tiles' **layout** position after 10 more pages | 27 of 48 moved, max **17,687 px** | **0 moved, 0 px** |
| Layout shift attributed to the photo tiles | — | **0.000** |
| Long tasks > 50 ms during the scroll | 0 | 1 (56 ms) |

The 1,000-photo case never requests more than one page at a time and never mounts more
than what has been scrolled into view. Page sizes are `limit=24` from `useImageGallery`;
the offset sequence is the proof that loading stays bounded.

### Why total CLS is not the grid

The script scroll-jumps to `scrollHeight` every 900 ms, so every append pushes the
footer and the "Showing N of M" line that are sitting in the viewport. Those are the only
layout-shift sources recorded (`FOOTER` and the status paragraph); the sum is 4.1, and
`gridAttributed` is **0**. A reader who is not pinned to the footer does not see the
grid move. The measured 24 px "movement" in an earlier pass was framer-motion's
`initial y: 24` entrance transform, not layout; measuring `offsetTop` instead of
`getBoundingClientRect` gives exactly 0.

## Album-size tiers

The grid keeps the old tier table, so small albums are not squeezed into quarter-width
tiles. Measured at 1440 × 900 with synthetic albums:

| Album | Columns | Column width | Max-width band |
|---|---|---|---|
| 2 photos | 2 | 438 px | 900 px |
| 12 photos | 4 | 322 px | 1600 px |

The unit test pins the tier/max-width table for 0, 1, 2, 3, 4, 5, 6, 7, 10, 11 and
24 photos at all four breakpoints. `getAlbumGridLayout` and its now-unused
`gridClassName` strings are deleted, so the build no longer ships CSS-column utilities
nothing renders.

## No-dimensions fallback

A synthetic 30-photo album with `width`/`height` stripped renders through the
`h-auto w-full` path. The far-offscreen tile measures **320 px** (the
`contain-intrinsic-size` floor) instead of collapsing to 0, and the document height is
3,634 px rather than the ~240 px a bare `content-visibility: auto` would produce. This
is the path the real API does not currently exercise (every published photo has
dimensions), but it no longer jumps while scrolling.

## UI follow-through

The UI gate's two assessments were run before and after the fixes; the P1 and P2s they
raised are now measured again on the final build:

- **Metadata contrast.** The tile index and the count/status/"Loading more" lines moved
  from `text-black/35–/50` at 10–14 px to `text-black/60` at 11 px. Composited over
  `#E9E2D6` that is **5.3:1** (AA for normal text), and the index keeps its tabular
  width.
- **First fold.** `whileInView` now pre-triggers at `600px` instead of `-8%`; the first
  tile's wrapper opacity is **1** at scroll 0 on both widths, so the heading is no longer
  followed by blank cream. Tab jumps at a human cadence (≥300 ms) also land on tiles
  already at opacity 1; only a zero-dwell key chain still catches the first frame of the
  0.2 s stagger + 0.5 s fade, which self-reveals without input (P3).
- **Reduced motion.** `motion-reduce:transition-none` on both print image branches:
  with `prefers-reduced-motion: reduce`, the image's computed `transition-property` is
  `none`.
- **Skeleton shape.** The loading skeleton now uses the same flex columns, max width and
  portrait placeholders as the loaded grid: at 1440 with `totalCount = 38`, four skeleton
  columns across the same 1360 px, not a 900 px two-column block.
- **Labels and lightbox.** The section count, the printed index and the lightbox counter
  use the album total, so Malta reads "38 photographs", "01 / 38" and "01 / 38" from the
  first page instead of "24". Pressing Next on the last loaded photo now asks for the
  next page: measured 24/38 → still 24/38 while the request is in flight → **25/38** when
  the page lands, with 38 tiles in the grid, instead of wrapping to 1.
- **Mid-pagination failure.** With every `offset > 0` request aborted, the page shows
  "Could not load the rest of the photos." + **Try again** while the first 24 tiles stay
  usable. The request count stopped at **3** (the retry policy) and stayed at 3 over the
  next 4 s — no observer loop. Unblocking and clicking Try again fetched the next page:
  **4 requests total, 38 tiles, error cleared**.
- **Touch targets.** Both Try again buttons now carry `inline-flex min-h-11 items-center`
  (44 px minimum).
- **Empty state.** An album with no photos renders "No photographs in this album yet."
- **Warm placeholder.** The empty print mat is `#E9E2D6/60` instead of a cool grey.
- **Detector.** After the fixes, the rendered scan at 1440/390 no longer reports the
  metadata contrast or undersized-text findings; the only remaining hits are two
  pre-existing footer contrast items and the two site-font `overused-font` warnings
  (untouched lines). `buried-raster` was a mid-fade capture and is dismissed: every
  in-view image settles at opacity 1 and none is broken.

## Layout DB

- New columns use `flex items-start gap-6`; the old CSS multi-column gap was 16 px. The
  extra 8 px reads as breathing room between prints and matches the 24 px vertical
  rhythm (`mb-6`) between tiles.
- Column count follows the old album-size tiers at 640 / 768 / 1024 px rather than the
  raw viewport count, so a two-photo album stays at two columns and only albums above
  ten photos get four.
- Photos are dealt by greedy aspect weight, so a portrait column is not filled as far as
  a landscape column; the 38-photo Malta page is visibly more level than the baseline.

## Screenshots (opened)

- Default grid: `screenshots/final-grid-1440.jpg`, `screenshots/final-grid-390.jpg`
- Mid-grid after paging: `screenshots/final-grid-1440-2.jpg`,
  `screenshots/final-grid-390-2.jpg`
- Hero/top: `screenshots/album-1440.jpg`, `screenshots/album-390.jpg`
- Initial skeleton: `screenshots/final-skeleton-1440.jpg`,
  `screenshots/final-skeleton-390.jpg`
- Missing-album error: `screenshots/final-error-1440.jpg`,
  `screenshots/final-error-390.jpg`
- Before (`main`): `/tmp/opencode/photo56-baseline-shots/before-grid-1440.png`,
  `before-grid-390.png`, `before-grid-1440-2.png`, `before-grid-390-2.png`

## Explore path

Home → search → album link → `/singleAlbum?album=Malta` → scroll through the grid to the
end (all 38 photos) → open a photo in the lightbox → arrow to the next/previous frame →
close → resize 1440 ↔ 390 ↔ 320 (no horizontal overflow) → `?album=Missing` (error
state) → initial loading skeleton with the API delayed 2 s. The browser walk and both
screenshots are recorded in `ui-review.md` beside this file.

## Known limits

- The admin asset manager still fetches the whole library (`GET /api/admin/photos` has no
  paged variant). A frontend-only change cannot bound that payload; it needs a backend
  slice and is not claimed here.
- The explicit columns reorder photos visually (row-balanced) versus CSS multi-column's
  strict column-major fill. Captions and the lightbox index keep the chronological photo
  index.
