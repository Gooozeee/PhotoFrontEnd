# PHOTO-235 frontend (TD-60, TD-73)

## Problem

- A move sends the whole photo record from the page-load snapshot (`buildPhotoPayload`), so a
  concurrent AI-metadata write is overwritten.
- The library selection is not intersected with the visible folder, so after a refresh a move can
  target photos that are no longer on screen.
- An upload retry after a timeout re-sends the file and the server stores a second photo.

## Changes

1. `api.updatePhotoAlbum(id, albumId)` calls `PATCH /api/photos/{id}` with `{ albumId }` only;
   every move (library drag/drop, context menu, bulk select, delete-album unlink, photos page
   batch and create-album-and-move) uses it instead of the full `PUT`.
2. `LibraryPage.selectedPhotos` is `currentPhotos` filtered by the selection, and
   `movePhotosToPath` drops ids that are not in the current folder.
3. Each queued upload gets one `uploadKey` (`crypto.randomUUID`) that survives retries and is
   sent as `Idempotency-Key`; the backend returns the stored photo for a repeated key.

## Proof

`npm run verify` (format:check, typecheck, lint, test:cov at 80/70, build, secret scan) plus the
targeted Vitest files. No rendered-surface change: no markup, style or copy is touched, so the
Impeccable 390/1440 gate does not apply.
