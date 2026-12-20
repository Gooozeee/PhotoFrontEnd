# PHOTO-234 - admin counts, context menu, rating badge

Queue row: PHOTO-234 (EP-PHOTO) - "Admin counts and the menu are wrong after a save".
Debt rows: TD-57 (album state after save/delete), TD-59 (admin a11y).
Branch `fix/photo-234-admin-counts-menu`, worktree `~/worktrees/PhotoFrontEnd/photo-234`,
based on `origin/main` (`d564e83`, PR #124 merged).

## Problem

- TD-57: `LibraryPage.savePhoto` (an album change in the editor) and both pages'
  `deleteSelectedPhotos` change `photos` but never `albums`, so folder counts and
  covers stay stale until Refresh. `PhotosPage.savePhoto` already reconciles.
- TD-59: `ContextMenu` is `fixed` but rendered inside `AdminShell`'s `space-y-6`
  container, so it inherits a 24 px top margin and the clamped position can end
  16 px below the fold. The status box is one live region that swaps
  `role`/`aria-live` between `status`/`polite` and `alert`/`assertive`, which
  screen readers do not reliably re-announce. The rating badge was 10 px and is
  already 11 px since #120 (`6d4d3cf`), verified - no change needed.

## Slices

1. TD-57 - album state after save/delete
   - Add `applyAlbumPhotoRemoval(albums, removedPhotos)` to
     `src/pages/admin/libraryUtils.ts`: decrements each album's `photosCount`,
     clears `coverPhotoId`/`coverPhotoUrl`/`coverThumbnailUrl` when the cover was
     deleted, clamps at 0.
   - `LibraryPage.savePhoto`: `applyAlbumPhotoMove(current, editorPhoto.albumId,
     updated.albumId, updated.id)`.
   - `LibraryPage.deleteSelectedPhotos` and `PhotosPage.deleteSelectedPhotos`:
     `applyAlbumPhotoRemoval` after the deletes succeed.
   - Tests: `libraryUtils.test.ts` (counts, cover clear, no-album, clamp,
     untouched album identity), `LibraryPage.test.tsx` (editor album change,
     deletion inside an album).
2. TD-59 - admin a11y
   - `ContextMenu`: portal to `document.body` with `createPortal`.
   - `LibraryPage`: a permanent `role="status"` region and a permanent
     `role="alert"` region instead of one swapping region.
   - `PhotosPage`: one permanent announcer pair at the page level; the visual
     `StatusMessage` boxes stay visual only, so three mounted copies cannot
     double-announce.
   - Tests: new `ContextMenu.test.tsx` (renders into `document.body`), live
     region presence in `LibraryPage.test.tsx`.

## Proof

- `npm run verify` (format, typecheck, lint, test:cov 80/70, build, secret scan).
- UI gate: Impeccable critique + audit, rendered check at 390 and 1440 px with
  screenshots.
- Independent `review` subagent on the diff.
