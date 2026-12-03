# PHOTO-67 — thumbnails and immutable caching

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#67` (Q-16)
**Repos:** `PhotoFrontEnd` (this branch), `PersonalBackEnd` (upload headers + backfill)
**Branch:** `feat/photo-67-thumbnails`
**Gate:** `npm run verify` in this repo; `bash scripts/verify.sh` in `PersonalBackEnd`

## Goal

Stop the portfolio fetching originals for grids and lightboxes, and make the stored
`thumb`/`preview` variants cacheable for a year, without a visible quality regression at
390 px or 1440 px.

## Measured baseline (before any change, 2026-12-03)

Cold visit, headless Chromium through the local Vite proxy to the live API, transfer bytes
from CDP `Network.loadingFinished`. Each scenario is a fresh browser context.

| Scenario | Viewport | Supabase requests | Transfer |
|---|---|---|---|
| Home (light table + best shots) | 390 | 13 | 191 KB |
| Home (light table + best shots) | 1440 | 13 | 592 KB |
| Album grid (Festival Italia) | 390 | 13 | 1,130 KB |
| Album grid (Festival Italia) | 1440 | 13 | 1,130 KB |
| Album + lightbox | 1440 | 21 | 1,227 KB |
| Home + series viewer | 1440 | 27 | 2,133 KB |

What the requests are:

- Album grid: 12 × `preview.webp` (800 px) plus the hero `full.webp` (1920 px).
- Lightbox: the selected `full.webp` (200–400 KB) on top of the grid previews.
- Series viewer: two `full.webp` frames (current + preloaded next) plus the preview strip.
- `thumb.webp` is 13 KB, `preview.webp` 40–110 KB, `full.webp` 200–500 KB for the same photo.
- Object metadata says `cache_control: max-age=3600`; a cold object returns
  `cache-control: public, max-age=3600` (Cloudflare `cf-cache-status: HIT` once warm).

The egress is therefore dominated by full-size frames in lightboxes and by the one-hour
cache lifetime; the grid already uses previews, not originals.

## Slices

### Slice 1 — variant helpers

`src/utils/getPreviewImageUrl.ts` grows `getImageVariantUrl`, `getThumbImageUrl` and
`getVariantSrcSet`; `getPreviewImageUrl` stays as the compatibility wrapper. Non-variant
URLs (static assets, tests) pass through unchanged.

Proof: `npx vitest run src/utils/getPreviewImageUrl.test.ts`.

### Slice 2 — lightbox quality and the preview control

`ImageModal` opens on the original (the #87 quality decision) and adds a `Preview` control
in the top bar for a lighter load. Album prev/next and returning from a similar photo start
on the original; only a similar-photo swap opens on the preview to cap egress, and the
visitor can press `Original`. The preview stays painted while the original decodes and a
failed original falls back to it once. The image box is capped at 900 px with
`max-width: min(900px, 100%)` and no forced width, so a source smaller than 900 px is not
stretched.

The home `SeriesViewer` is deliberately left on `full.webp`: its 1430 px frame at 1440
would upscale an 800 px preview 1.79×. The ticket's lightbox is the `ImageModal`; a future
1280–1600 px display variant is the follow-up for the series frame.

Proof: `npx vitest run src/components/ImageModal.test.tsx src/pages/poc/LightTablePoc.test.tsx`.

### Slice 3 — grids request a variant, hero stops fetching the original

`SingleAlbumPage` passes `src`/`srcSet`/`sizes` for the grid and lists **both** `thumb` and
`preview` with honest `w` descriptors from the photo's aspect ratio, so a 300 px slot on a
1× screen takes the 300 px thumbnail and a wider slot or a 2× screen takes the preview. It
gives the hero a `preview`/`full` `srcSet` and passes the cover photo's dimensions when the
cover is one of the loaded photos, so a portrait cover advertises its real widths instead
of the 800/1920 box. `BestShots` uses the same two candidates. The `src` fallback is the
preview. `useImageGallery` exposes `thumbnailUrl` so the component does not have to parse a
URL twice. `SingleAlbumImage` accepts `srcSet`, `sizes` and `originalImageUrl`.

Proof: `npx vitest run src/pages/SingleAlbumPage.test.tsx src/components/SingleAlbumImage.test.tsx src/hooks/useImageGallery.test.ts`.

### Slice 4 — immutable headers on upload (PersonalBackEnd)

`SupabaseStorageApiBlobStorage.UploadAsync` writes `max-age=31536000, immutable` for the
content-addressed `photos/{uploadId}/{variant}.webp` objects; the S3 adapter sets the same
`CacheControl`. Existing objects are backfilled with `scripts/backfill-photo-cache.sh`
(service-role key) or the equivalent `storage.objects.metadata` update.

Proof: `dotnet test src/Tests/Tests.Unit --filter BlobStorageAdapterTests`; header check with
`curl -I` for `thumb`, `preview`, `full`.

### Slice 5 — evidence and the ticket

Before/after screenshots at 390 and 1440 px, the transfer table above, and the header output
go in `evidence.md`; the ticket gets the same table and a link to the PRs.

## Post-merge correction (2026-12-04)

PR #86 shipped the plan above; PR #87 then moved the lightbox back to the original and
every grid back to the preview for quality. That reversal also removed the thumbnail
candidate, so the grid and home transfer returned to the #86 baseline, while `evidence.md`
still described the #86 numbers. This branch keeps #87's lightbox choice, restores the
`thumb` candidate where it is honestly native, corrects the hero's portrait descriptors,
hardens the URL helper (`http(s)` only, no `srcset` separators), avoids upscaling a small
original in the lightbox, and rewrites the evidence against shipped `main`. The new
measurements are in `evidence.md`.

## Risks and rollback

- **Quality floor:** the grid is a `srcset`, not a fixed downgrade. The browser takes the
  thumbnail only when the slot has enough physical pixels for it (300 px at 1×), and takes
  the 800 px preview on a 2× screen or a wider slot. The 1440 viewport puts the thumb in a
  ~322 px slot, a 1.07× upscale that is not visible; at 1472 px and above the `24vw` clause
  takes the preview. The lightbox opens the original; `Preview` is the lighter option, and
  the box is capped at 900 px without upscaling a smaller source. The home series viewer is
  unchanged: its 1.79× stretch would be visible, so it stays on `full`. A 1280 px display
  variant is the follow-up.
- **Cache safety:** every stored photo URL contains a random upload id and is never
  overwritten, so `immutable` is safe. A replaced photo gets a new id.
- **Rollback:** revert the frontend commits; images fall back to the old `src` URLs. Revert
  the backend commit and the next upload writes `3600` again; existing metadata can be reset
  with the same backfill in reverse.
