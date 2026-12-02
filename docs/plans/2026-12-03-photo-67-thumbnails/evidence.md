# PHOTO-67 — evidence

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#67`
**Branch:** `feat/photo-67-thumbnails`
**Gate:** `npm run verify` (this repo)

## Commands

| Command | Exit | Result |
|---|---|---|
| `npm run format:check` | 0 | all files formatted |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | 0 errors / 3 baseline warnings (ceiling 3) |
| `npm run test:cov` | 0 | 45 files, 277 tests; 85.67 lines / 78.06 branches |
| `npm run build` | 0 | 1.87 s; one existing chunk-size warning |

The three lint warnings are the baselined TD-40 findings in `UploadPage.tsx`; no new
warning was added. The security review's URL-parsing and fallback-order findings were
fixed before the final run.

## Before and after — transfer per cold visit

Headless Chromium (CDP `Network.loadingFinished`), fresh browser context per scenario,
local Vite server proxying the live API. `deviceScaleFactor: 1`.

| Scenario | Width | Before | After | Change |
|---|---|---|---|---|
| Home (light table + best shots) | 390 | 187 KB / 13 req | 187 KB / 13 req | 0 |
| Home | 1440 | 578 KB / 13 req | 578 KB / 13 req | 0 |
| Album grid (Festival Italia) | 390 | 1,103 KB / 13 req | 736 KB / 12 req | −33 % |
| Album grid | 1440 | 1,103 KB / 13 req | 251 KB / 13 req | −77 % |
| Album + lightbox | 390 | 1,199 KB / 21 req | 831 KB / 20 req | −31 % |
| Album + lightbox | 1440 | 1,199 KB / 21 req | 291 KB / 17 req | −76 % |
| Home + series viewer | 390 | 1,599 KB / 20 req | 829 KB / 18 req | −48 % |
| Home + series viewer | 1440 | 2,083 KB / 27 req | 1,314 KB / 25 req | −37 % |
| Album, warm reload | 1440 | 0 KB | 0 KB | cache hit both |

Before, the cold album view was 12 previews plus the hero `full.webp`; the lightbox added
another `full.webp`. After, the hero and the lightbox start on `preview.webp`; a large album
at 1440 px serves 300 px thumbnails for its ~310 px tiles. The original is requested only
when the visitor presses **Original**.

Object sizes for one Festival Italia photo: `thumb.webp` 13,020 B, `preview.webp` 59,066 B,
`full.webp` 207,212 B; the lightbox's opener photo is 376,563 B at `full`.

The warm reload is already 0 KB with the current `max-age=3600`; the immutable header
(backend PR) extends that from one hour to one year and keeps intermediaries from
revalidating a content-addressed object.

## Cache headers

Current object metadata and response (before the backfill):

```
$ curl -sI .../photos/65d66785b9cb42b1820f261f443ea276/thumb.webp | grep -i cache-control
cache-control: public, max-age=3600

$ curl -s .../storage/v1/object/info/public/photo-backend/photos/65d66785b9cb42b1820f261f443ea276/thumb.webp
{"cache_control":"max-age=3600", ...}
```

The backend writes `max-age=31536000, immutable` for new uploads and the backfill sets the
same value on the existing `photos/*/{thumb,preview,full}.webp` objects. Upload ids make the
paths content-addressed, so a year-long immutable cache cannot serve a replaced photo.

## Screenshots

Side-by-side, before (left) and after (right). All captured at the same scroll position
after the images settled.

- [Album grid, 390](screenshots/album-grid-390.jpg)
- [Album grid, 1440](screenshots/album-grid-1440.jpg)
- [Lightbox, 390](screenshots/lightbox-390.jpg)
- [Lightbox, 1440](screenshots/lightbox-1440.jpg)
- [Series viewer, 390](screenshots/series-390.jpg)
- [Series viewer, 1440](screenshots/series-1440.jpg)

What the comparison shows:

- 390 px: identical framing and sharpness; previews are downscaled, not upscaled.
- 1440 px album grid: tiles render from 300 px thumbnails at ~310 px, a 3 % upscale that is
  not visible at normal distance; retina screens select the 800 px preview.
- 1440 px lightbox: the 800 px preview is displayed at its natural size instead of upscaling
  to the viewport; **Original** restores the previous full-bleed view.
- 1440 px series viewer: same choice — sharp preview at natural size, **Original** restores
  the full frame. Rendering the 800 px preview full-bleed would have been a visible upscale,
  so the viewer deliberately does not stretch it.

## Coverage

Before: 85.56 lines / 77.80 branches (263 tests).
After: 85.67 lines / 78.06 branches (277 tests). No threshold changed.
