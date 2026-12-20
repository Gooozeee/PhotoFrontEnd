# PHOTO-233 - stop re-fetching originals for thumbnails and in the lightbox

- Date: 2026-12-20
- Branch: `fix/photo-233-egress`, from `origin/main` (`c238ce0`)
- Ticket: PHOTO-233 (EP-PHOTO), debt TD-53, tracked as Q-16
- Owner note (18 Dec): Q-16 merged here - flip the lightbox default to preview and measure the
  egress drop once.

## Problem

TD-53 measured 4.11 / 5 GB Supabase egress with only 80 MB stored: the photo bucket is served
over and over, not the database. Two frontend paths still ask for the 1920 px `full.webp`:

1. **The lightbox opens on the original.** `ImageModal` starts with `showOriginal = true` and
   resets back to the original on every next/prev, so each thumbnail click fetches the largest
   variant. Every caller (`SingleAlbumPage`, `HighlightsStrip`, `BestShots`, `SmartCollections`,
   `NavBar`, `PhotoSearch`) hits this.
2. **Some thumbnail slots fall back to the original.** `SimilarPhotosRow` renders eight 96 px
   thumbs with `photo.thumbnailUrl ?? photo.url`, and `HighlightsStrip` ends its source chain at
   `photo.url`; when no thumbnail is stored, a strip of thumbnails pulls originals.

## Slices

1. **Lightbox default** - `src/components/ImageModal.tsx`: open on the 800 px `preview`, stay on the
   preview across photo navigation, keep the existing Original/Preview toggle (and the failure
   fallbacks) one tap away.
2. **Thumbnail paths** - `src/components/SimilarPhotosRow.tsx` and
   `src/components/HighlightsStrip.tsx`: a thumbnail slot resolves `thumb`/`preview` before the
   original, never the other way round.
3. **Tests and evidence** - flip the `ImageModal` assertions, add a "the original is not requested
   until asked" case, cover the two thumbnail paths, then record what is measurable locally and
   the one owner step for the real egress number.

## Out of scope

- Supabase bucket cache headers (storage configuration, not this repo).
- The album hero cover, which deliberately offers `full` for one image per album.
- Admin editor surfaces, which are owner-only and need the original.

## Proof

`npm run verify` (format:check, typecheck, lint, test:cov 80/70, build, secret-scan).
UI gate for the lightbox: Impeccable critique + audit, rendered at 390 and 1440 px.
