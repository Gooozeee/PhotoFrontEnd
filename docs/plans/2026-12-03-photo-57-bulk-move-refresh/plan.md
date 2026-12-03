# PHOTO-57 — bulk move refreshes the visible library immediately

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#57`
**Repo:** `PhotoFrontEnd` (this branch)
**Branch:** `fix/photo-57-bulk-move-refresh`
**Gate:** `npm run verify`

## Goal

Moving several photos to an album must update the photos and the album views in the same
render cycle, without the owner pressing Refresh.

## What the checkout shows

- `PhotosPage` (legacy `/admin/photos`) already updates the photo records and the album
  counts after a bulk move; its regression test covers the counts.
- The active admin manager is `LibraryPage` (`/admin/library`, linked from `AdminShell`).
  A bulk move there is drag-and-drop of a multi-selection onto a folder, or the photo
  context menu. `movePhotosToPath` updated the photo records one request at a time but
  never touched `albums`, so folder tiles kept the old `photosCount` until a manual
  refresh. The multi-select context menu also moved only the context photo.
- The album tile count is the visible measure of the move, so this is the reported bug.

## Slices

### Slice 1 — one album-move helper

Move `applyAlbumPhotoMove` from `PhotosPage` into `libraryUtils.ts` as a pure exported
helper typed on `AdminAlbum`. `PhotosPage` imports it, so the two admin managers share the
same count and cover rules.

Proof: `npx vitest run src/pages/admin/libraryUtils.test.ts src/pages/admin/PhotosPage.test.tsx`.

### Slice 2 — LibraryPage applies the move locally

`movePhotosToPath` applies each updated photo to the photo list and the album list as its
request returns, so the folders already on screen receive the new counts and cover state.
Nothing is re-fetched, and a later request that fails leaves the earlier moves visible.
The photo context menu's *Move to folder…* applies to the whole selection when the
right-clicked photo is selected.

Proof: `npx vitest run src/pages/admin/LibraryPage.test.tsx`.

### Slice 3 — regression test

Add a LibraryPage test that selects two root photos, drags them onto an album folder, and
asserts without a reload that the folder count rises, the photos leave the root view, and
both appear when that folder is opened. Unit tests for the helper cover the count and cover
branches.

Proof: `npm run verify`.

## Non-goals

- No server change: `PUT /api/photos/{id}` already returns the destination `albumName`.
- No visual redesign of the Library grid or folder tree.
- No change to the legacy `PhotosPage` behaviour beyond importing the shared helper.
