# PHOTO-67 — evidence

**Date:** 2026-12-04
**Ticket:** `Gooozeee/PersonalKnowledgeBase#67`
**Branch:** `fix/photo-67-variant-correctness`
**Gate:** `npm run verify` (this repo)
**Base:** `main` at `0471013`

## What shipped, and what this branch corrects

- **PR #86** added the `thumb`/`preview` helpers, the original-on-demand lightbox, thumbnail
  grids and the immutable upload header (backend #228).
- **PR #87** restored quality: the lightbox opens the original and grids went back to the
  800 px preview. That also reverted the thumbnail *candidate* for every grid, so the
  grid and home transfer went back to the #86 baseline.
- **This branch** keeps #87's lightbox decision and restores the thumbnail candidate where
  it is honestly native. `srcset` lets the browser choose: a 300 px tile on a 1× screen
  takes `thumb.webp`, a 300 px tile on a 2× screen takes `preview.webp`, and the 1920 px
  original is never in a grid list. The cover descriptors now use the cover photo's real
  dimensions, the URL helper only accepts `http(s)` and rejects `srcset` separators, and
  the lightbox no longer upscales an original smaller than 900 px.
- **Failure paths** are covered too: a thumbnail that fails drops the candidate list so the
  preview in `src` loads (verified in the browser by blocking `**/thumb.webp*`; the tile
  shows the preview, not alt text), and after the original itself fails the lightbox shows
  a non-interactive "Original unavailable" instead of inviting a retry.

The original #86 measurement is kept below under *Historical #86 numbers*; the table that
matters for the shipped site is *Transfer on shipped main vs this branch*.

## Commands

| Command | Exit | Result |
|---|---|---|
| `npm run format:check` | 0 | all files formatted |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | 0 errors / 2 baseline warnings (ceiling 3) |
| `npm run test:cov` | 0 | 50 files, 403 tests; 88.70 lines / 80.86 branches |
| `npm run build` | 0 | 1.95 s; one existing chunk-size warning |

The two lint warnings are the baselined TD-40 findings (`useImageGallery.ts` and
`UploadPage.tsx`); no new warning was added and the ceiling was not raised.

## Transfer on shipped main vs this branch

Headless Chromium (CDP `Network.loadingFinished`), fresh browser context per scenario,
local Vite server proxying the live API, `deviceScaleFactor: 1`, same scroll pass over the
page. Only `*.supabase.co` responses are counted.

| Scenario | Before (main `0471013`) | This branch | Change |
|---|---|---|---|
| Home, 390 | 578 KB / 13 req | 187 KB / 13 req | **−68 %** |
| Home, 1440 | 578 KB / 13 req | 578 KB / 13 req | 0 |
| Album grid, 390 | 736 KB / 12 req | 736 KB / 12 req | 0 |
| Album grid, 1440 | 1,103 KB / 13 req | 534 KB / 13 req | **−52 %** |
| Album grid, 1920 | 1,103 KB / 13 req | 1,103 KB / 13 req | 0 |
| Album, warm reload, 1440 | 0 KB | 0 KB | cache hit both |
| Album + lightbox, 390 | 548 KB / 10 req | 548 KB / 10 req | 0 |
| Album + lightbox, 1440 | 811 KB / 13 req | 502 KB / 11 req | **−38 %** |
| Home + series viewer, 1440 | 2,343 KB / 32 req | 2,083 KB / 27 req | unchanged by this branch |

The home 390 drop is `BestShots`: #87 made all six tiles request the 800 px preview; the
`thumb` candidate is back, so a ~169 px tile on a 1× screen takes the 13 KB file again. The
album 1440 drop is the large-album grid: a 300 px slot on a 1× screen takes the 300 px
thumbnail instead of the 800 px preview. At 390 and 1920 the slot is wider than the
thumbnail and the browser keeps the preview, so those rows are intentionally unchanged.
The lightbox row improves because it now loads a thumbnail grid underneath, while the
lightbox still opens the photo that launched it on the original. Album prev/next keeps
the original; only a similar-photo swap starts on the preview to cap egress.

Request counts vary with lazy-load timing; the DPR rows below loaded more home sections, so
compare the bytes and the variant mix, not the count. The lightbox row opens one photo and
does not press next; album prev/next now stays on the original.

The series viewer is deliberately untouched: its 1,430 px frame at 1440 would upscale the
800 px preview 1.79×. A 1280–1600 px display variant is the follow-up. The small request
difference in that row is lazy-load timing, not this change.

### The quality floor holds at high DPR

`srcset` takes the thumbnail up to a ~322 px slot at 1× (≤1.07×) and the preview above that
or at higher DPR:

| Scenario | DPR | Chosen variants | Transfer |
|---|---|---|---|
| Home, 390 | 1 | 13 × `thumb` | 187 KB |
| Home, 390 | 2 and 3 | 7 × `thumb`, 11 × `preview` | 838 KB |
| Album grid, 1440 | 1 | 12 × `thumb`, 1 × `full` (hero) | 534 KB |
| Album grid, 1440 | 2 | 12 × `preview`, 1 × `full` (hero) | 1,103 KB |
| Album grid, 390 | 2 | 12 × `preview` | 736 KB |
| Album grid, 390 | 3 | 12 × `preview`, 1 × `full` (hero) | 1,103 KB |

At 390 DPR 3 the hero still takes `full.webp` because a 390 px slot at 3× needs 1,170 px;
that is the same file the page used before, not a regression. It is the reason a future
1280 px variant is listed as a follow-up rather than claimed here.

## Quality floor — screenshots

Same page, same scroll position, before (main `0471013`) and after (this branch):

- [Album grid, 390 before](screenshots/fix-album-before-390.jpg) /
  [after](screenshots/fix-album-after-390.jpg)
- [Album grid, 1440 before](screenshots/fix-album-before-1440.jpg) /
  [after](screenshots/fix-album-after-1440.jpg)
- [BestShots, 390 before](screenshots/fix-bestshots-before-390.jpg) /
  [after](screenshots/fix-bestshots-after-390.jpg) — section crops, because the grid is
  below the fold
- [Lightbox, 1440 before](screenshots/fix-lightbox-before-1440.jpg) /
  [after](screenshots/fix-lightbox-after-1440.jpg)

The 390 album grid is identical (both rows already took the preview). The 1440 album grid
is a 300 px thumbnail in a ~322 px slot (4 columns: `(1440 − 80 − 72) / 4`), a 1.07×
upscale that is not visible at this size; the comparison images are indistinguishable. BestShots at 390 is identical and slightly sharper
because the 300 px file is downscaled into a ~169 px tile. The 1440 lightbox is identical:
it still opens the original, now capped by `max-w: min(900px, 100%)` so a source smaller
than 900 px is no longer stretched.

## Cache headers

Unchanged from the backend half (`PersonalBackEnd#228`): new uploads write
`Cache-Control: max-age=31536000, immutable`. Existing objects still need the owner to run
`scripts/backfill-photo-cache.sh` with the service-role key, and the project-level egress
counter still needs the Supabase dashboard after deploy. The visitor-side transfer above is
the part this repo can prove.

## Coverage

This branch (after merging current main): 88.70 lines / 80.86 branches, 403 tests in 50 files. The branch adds
coverage for the failed-original fallback, album navigation staying on the original, the
thumbnail candidate in BestShots, the portrait cover descriptors and the URL-helper
rejection cases. No threshold changed.

## Historical #86 numbers

Kept so the earlier PR's evidence is not silently rewritten. These were measured on
`feat/photo-67-thumbnails` before #87:

| Scenario | Width | #86 | Note |
|---|---|---|---|
| Home | 390 | 187 KB | BestShots on `thumb` |
| Home | 1440 | 578 KB | |
| Album grid | 390 | 736 KB | |
| Album grid | 1440 | 534 KB | thumbs in 300 px slots |
| Album grid | 1920 | 1,102 KB | preview |
| Album + lightbox | 390 | 831 KB | lightbox opened on preview |
| Album + lightbox | 1440 | 659 KB | lightbox opened on preview |
| Home + series viewer | 1440 | 2,083 KB | unchanged |

#87 changed the lightbox to the original and the grids to preview; those two rows are why
the shipped main numbers in the current table are higher than the #86 rows.

## Follow-ups

- **Series viewer:** add a 1280–1600 px display variant and use it at 1440 instead of
  `full.webp`.
- **Backend delete/cache:** the security review found that a failed CDN purge after a
  delete can leave an `immutable` copy reachable for up to a year. Treat a failed purge as
  a failed delete or enqueue a retrying purge with an alert. Tracked for the backend repo;
  not changed here (gated delete path).
