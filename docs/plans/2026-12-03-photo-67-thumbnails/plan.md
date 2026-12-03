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

### Slice 2 — lightbox opens the original on demand

`ImageModal` derives the preview from the original URL, shows it first, and adds an
`Original` / `Preview` control in the top bar. Similar-photo swaps reset to the preview;
the preview stays painted while the original decodes and a failed original falls back to
it. The image box is capped at 900 px, so the toggle does not resize the photo and the
preview never upscales beyond 1.125×.

The home `SeriesViewer` is deliberately left on `full.webp`: its 1430 px frame at 1440
would upscale an 800 px preview 1.7×. The ticket's lightbox is the `ImageModal`; a future
1280–1600 px display variant is the follow-up for the series frame.

Proof: `npx vitest run src/components/ImageModal.test.tsx src/pages/poc/LightTablePoc.test.tsx`.

### Slice 3 — grids request a variant, hero stops fetching the original

`SingleAlbumPage` passes `src`/`srcSet`/`sizes` for the grid (`thumb`, `preview`, with
honest `w` descriptors from the photo's aspect ratio) and gives the hero a
`preview`/`full` `srcSet` so small screens take the preview and desktop keeps the original.
The `src` fallback is the thumbnail. `useImageGallery` exposes `thumbnailUrl` so the
component does not have to parse a URL twice. `SingleAlbumImage` accepts `srcSet`, `sizes`
and `originalImageUrl`.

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

## Risks and rollback

- **Quality floor:** previews are 800 px. The lightbox caps its image box at 900 px, so the
  preview is at most a 1.125× upscale at any window height; `Original` restores the 1920 px
  bytes. The home series viewer is unchanged: its 1.7× stretch would be visible, so it stays
  on `full`. Mobile is unchanged (both variants are capped by the viewport).
- **Cache safety:** every stored photo URL contains a random upload id and is never
  overwritten, so `immutable` is safe. A replaced photo gets a new id.
- **Rollback:** revert the frontend commits; images fall back to the old `src` URLs. Revert
  the backend commit and the next upload writes `3600` again; existing metadata can be reset
  with the same backfill in reverse.
