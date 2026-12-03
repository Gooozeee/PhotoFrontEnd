# UI review — public album grid (`/singleAlbum`)

**Date:** 2026-12-03
**Target:** `src/pages/SingleAlbumPage.tsx`, `src/components/SingleAlbumImage.tsx`
**Branch:** `feat/photo-56-grid-performance`
**Re-verified on:** the final rebased HEAD `915be7f`+docs (base `7696054`, photo-21 +
photo-58) — same verdict, no new findings; gate 372 tests / 49 files,
88.4 / 80.34.

**Method:** dual-agent — A: design critique (ui-review agent), B: deterministic detector +
browser evidence (general agent); both read the same final working tree, plus the author's
own Playwright captures. `impeccable context` ran on the target.

## Verdict: PASS WITH NOTES

**Score: 8.5/10** — usability 9, hierarchy 9, craft 8.5, states 8.5, accessibility 8.5.
The change is a refinement of the incumbent print-on-paper world, not a redesign: cream
ground, white mat, serif captions, tabular index and the orange focus ring all survive.

## What works

- **The ticket's claim is proven in the browser, not just by unit tests.** Appending page
  two moves **0 of 24** already-rendered tiles at 1440 and 390; layout positions are
  identical, the same DOM nodes are reused, and `scrollY` does not change.
- **No jump from image decoding.** Every dimensioned tile reserves its `aspect-ratio` box;
  document height is identical before and after the previews load (4,371 → 4,371 at 1440,
  13,682 → 13,682 at 390), and 0 of 24 tiles shift.
- **The approved look is intact.** 4 / 3 / 2 / 1 columns at 1440 / 768 / 640 / 390;
  small albums keep wide tiles (2 photos → 2 × 438 inside 900 px); the 16 → 24 px gutter
  now matches the 24 px vertical rhythm; captions, index, mat and shadow are unchanged.
- **States are real.** Loading skeleton matches the grid (4 columns / 1360 px / 3:4
  placeholders), the missing-album and API-down errors are distinct, mid-pagination
  failure offers a working Try again, the empty album says so, and metadata contrast is
  AA (5.33:1) at 11–14 px.
- **Interaction holds.** Focus ring visible and unclipped at 390/320; reduced motion
  honoured (`transition-property: none`); no horizontal overflow at 320–1440; no console
  or page errors and no failed requests in normal flows.

## P0 — blocking

None.

## P1 — must fix

None.

## P2 — this slice

- **Column-major numbering vs the visual reading order — owner decision.** Columns are
  filled by aspect weight, so with four columns one column reads `01, 07, 12` down it
  while the eye reads `01 02 03 04` across the top; at 768 a band reads `06 07 05`, and the
  album end reads `23 22 24`. DOM/Tab order is column-major. This is **not** a WCAG
  failure: every tile is reachable in a predictable physical path, the index is not in
  the accessible name (`aria-label="View <caption>"`), and no task depends on order. It
  becomes P1 if the index is exposed to AT, the album gains narrative order, or the grid
  becomes a list of links. Options: accept it as the gallery's reading order (documented
  in `evidence.md`), or schedule a two-axis grid placement in chronological DOM order
  (prefix-stable, so the append guarantee survives). **The owner must pick one.**

## P3 — polish (carried, not blocking)

- A zero-dwell key chain (holding Tab / automation) can still catch the first frame of a
  tile's 0.2 s stagger + 0.5 s fade as it enters; it self-reveals without input. Human
  cadence (≥300 ms) is already visible on arrival.
- Hero status `38 photos` is `white/45` over a 60 % cover photo; AA on the darkest part
  (4.52:1) but not guaranteed over a bright frame. Pre-existing, one token (`white/65`).
- Error and empty copy sit near the fold under the 72 vh hero; a compact hero for
  non-gallery states would lift both. Pre-existing layout.
- Footer contrast (`white/35` eyebrow ≈ 3.1:1, `white/30` links ≈ 2.6:1) is a real AA
  miss on the same route, untouched by this diff; worth a `TECH_DEBT` row.
- Ragged tail: the last page can leave column 1 one landscape tile short; masonry
  character, not a defect.
- Lightbox metadata is 10 px `white/45`; pre-existing. Edge paging has no in-modal
  "loading" feedback for the one request it may start (it holds at `24 / 38` until the
  page lands, then advances), which is acceptable but could be a `role="status"`.

## Detector

- File scan (`SingleAlbumPage.tsx`, `SingleAlbumImage.tsx`, `index.css`): 2
  `overused-font` warnings at `index.css:1` and `:11` — **dismissed**, untouched site
  typography, identical on `main`.
- Rendered scan (1440 / 390): the previous metadata `low-contrast` and all
  `undersized-ui-text` findings are **gone** after the fix (index 11 px / 5.33:1). The
  only remaining contrast hits are the pre-existing footer pair above.
- `buried-raster` (mid-fade captures) **dismissed**: after settling, 38/38 images are at
  opacity 1 and none is broken.
- No `content-hidden-at-rest`, `first-viewport-column-overflow`, `text-occlusion`,
  `broken-image` or `script-error` findings on this route.

## Evidence

- Screenshots (committed, opened): `screenshots/final-grid-1440.jpg`,
  `final-grid-1440-2.jpg`, `final-grid-390.jpg`, `final-grid-390-2.jpg`,
  `final-skeleton-1440.jpg`, `final-skeleton-390.jpg`, `final-error-1440.jpg`,
  `final-error-390.jpg`, `album-1440.jpg`, `album-390.jpg`.
- Assessment A: `/tmp/opencode/ui-review/recheck/` (`fold-at-0-1440.png`,
  `focus-first-1440.png`, `miderror-recovered-1440.png`, `empty-1440.png`,
  `grid-768.png`, `modal-counter-1440.png`) and `/tmp/opencode/ui-review/final/`
  (`edge-24-lightbox.png`, `edge-25-after.png`, `retry-390.png`, `retry-initial-390.png`,
  `tab12-at-700ms.png`, `rapid-chain-0.png`).
- Assessment B: `/tmp/opencode/ui-review/final-b/` (`390-01-lightbox-next.png`,
  `1440-01-lightbox-next.png`, `390-02-midfail-retry.png`, `320-04-grid.png`,
  `detect*.json`, `results.json`).
- Baseline (`main`): `/tmp/opencode/photo56-baseline-shots/`.
- States walked: default page 1 and full album, initial skeleton (API delayed), missing
  album, API down, mid-pagination failure + recovery, empty album, 3-photo and 2-photo
  albums, long two-line captions, lightbox first/edge/last, keyboard focus, 320 / 390 /
  640 / 768 / 1440, reduced motion.
- Exploratory path: home → album → scroll to the end → open a photo → Next through the
  loaded set → edge paging → close → resize → error/loading/empty states.

## Shortest path to PASS

1. Owner accepts column-major numbering as the gallery's reading order, or schedules the
   computed two-axis placement follow-up.
2. Record the P3s above in the ticket handoff (`TECH_DEBT` for footer contrast and hero
   status if adopted).
