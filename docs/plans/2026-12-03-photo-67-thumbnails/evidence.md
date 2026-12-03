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
| `npm run test:cov` | 0 | 45 files, 281 tests; 85.56 lines / 78.27 branches |
| `npm run build` | 0 | 1.85 s; one existing chunk-size warning |

The three lint warnings are the baselined TD-40 findings in `UploadPage.tsx`; no new
warning was added. The security and UI review findings were fixed before this run:
portrait `w` descriptors, interactive-key suppression in the lightbox, the Original
control moved to the top bar with the Close treatment, a stable frame while the original
decodes, the hero `srcSet`, and the search-grid thumbnail fallback.

## Before and after — transfer per cold visit

Headless Chromium (CDP `Network.loadingFinished`), fresh browser context per scenario,
local Vite server proxying the live API. `deviceScaleFactor: 1`.

| Scenario | Width | Before | After | Change |
|---|---|---|---|---|
| Home (light table + best shots) | 390 | 187 KB / 13 req | 187 KB / 13 req | 0 |
| Home | 1440 | 578 KB / 13 req | 578 KB / 13 req | 0 |
| Album grid (Festival Italia) | 390 | 1,103 KB / 13 req | 736 KB / 12 req | −33 % |
| Album grid | 1440 | 1,103 KB / 13 req | 534 KB / 13 req | −52 % |
| Album grid | 1920 | 1,102 KB / 13 req | 1,102 KB / 13 req | 0 |
| Album + lightbox | 390 | 1,199 KB / 21 req | 831 KB / 20 req | −31 % |
| Album + lightbox | 1440 | 1,199 KB / 21 req | 659 KB / 18 req | −45 % |
| Album + lightbox | 1920 | 1,199 KB / 21 req | 1,199 KB / 21 req | 0 |
| Album, warm reload | 1440 | 0 KB | 0 KB | cache hit both |
| Home + series viewer | 1440 | 2,083 KB / 27 req | 2,083 KB / 27 req | 0 (see below) |

Before, the cold album view was 12 previews plus the hero `full.webp`; the lightbox added
another `full.webp`. After, large albums at 1024–1471 px serve `thumb.webp` for their
~310 px tiles (12 thumbs instead of 12 previews), the hero uses `preview` on small screens
and `full` on desktop through `srcSet`, and the lightbox starts on `preview.webp` and
fetches the original only when **Original** is pressed.

At 1472 px and above the grid deliberately stays on the 800 px preview: a 300 px thumb in a
380+ px tile would be a visible upscale. The lightbox and hero savings still apply there.
A 1920 px desktop therefore gains nothing from the grid change; the one-year cache header
is what helps it on repeat visits.

Object sizes for one Festival Italia photo: `thumb.webp` 13,020 B, `preview.webp` 59,066 B,
`full.webp` 207,212 B; the lightbox's opener photo is 376,563 B at `full`.

The warm reload is already 0 KB with the current `max-age=3600`; the immutable header
(backend PR) extends that from one hour to one year and keeps intermediaries from
revalidating a content-addressed object. The measurement harness cannot show a one-year
cache in a two-second test, so this row is intentionally unchanged.

The **home series viewer is unchanged**. It still opens on `full.webp`: its frame is
1430 px wide at 1440, and stretching the 800 px preview into it is a 1.7× upscale that the
quality floor forbids. A future 1280–1600 px display variant (or a deliberate reframing of
the viewer) is the follow-up; the ticket's lightbox (`ImageModal`) is the surface that now
opens on the preview. This is recorded in the PR and on the ticket.

## Quality floor

Side-by-side, before (left) and after (right), same scroll position after the images
settled:

- [Album hero, 390](screenshots/album-hero-390.jpg)
- [Album hero, 1440](screenshots/album-hero-1440.jpg)
- [Album grid, 390](screenshots/album-grid-390.jpg)
- [Album grid, 1440](screenshots/album-grid-1440.jpg)
- [Lightbox, 390](screenshots/lightbox-390.jpg)
- [Lightbox, 1440](screenshots/lightbox-1440.jpg)

What the comparison shows:

- 390 px: identical framing and sharpness; the grid uses previews, the lightbox uses the
  preview downscaled to the viewport.
- 1440 px album grid: tiles render from 300 px thumbnails at ~312 px (4 % upscale, not
  visible); portrait images use honest `225w`/`600w` descriptors, so the browser picks the
  preview instead of stretching a 225 px thumb.
- 1440 px lightbox: the image box is capped at 900 px, so the 800 px preview is at most a
  1.125× upscale (measured 886 px at 1440×900, 900 px at 1440×1080 and 1440×1300), not the
  1.45×/1.7× a full-frame stretch would give at taller windows. **Original** swaps in the true
  image, the preview stays painted while it downloads, and a failed original falls back.
- 1440 px album hero: `srcSet` picks the full image, so it is identical to before; at 390
  it uses the preview instead of downloading the original.
- The series viewer is untouched and visually identical to before.

## Cache headers

Current object metadata and response (before the backend backfill):

```
$ curl -sI .../photos/65d66785b9cb42b1820f261f443ea276/thumb.webp | grep -i cache-control
cache-control: public, max-age=3600

$ curl -s .../storage/v1/object/info/public/photo-backend/photos/65d66785b9cb42b1820f261f443ea276/thumb.webp
{"cache_control":"max-age=3600", ...}
```

The backend writes `max-age=31536000, immutable` for new uploads and
`scripts/backfill-photo-cache.sh` re-uploads the existing variants with the same header.
Upload ids make the paths content-addressed, so a year-long immutable cache cannot serve a
replaced photo; deleting a photo purges its three URLs best-effort.

## Coverage

Before: 85.56 lines / 77.80 branches (263 tests).
After: 85.56 lines / 78.27 branches (281 tests). No threshold changed.
