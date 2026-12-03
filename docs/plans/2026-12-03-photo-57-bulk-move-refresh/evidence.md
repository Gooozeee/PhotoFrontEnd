# PHOTO-57 — evidence

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#57`
**Branch:** `fix/photo-57-bulk-move-refresh`
**Gate:** `npm run verify` (this repo)

## Commands

| Command | Exit | Result |
|---|---|---|
| `npm run format:check` | 0 | all matched files use Prettier style |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | 0 errors / 3 baseline warnings (ceiling 3) |
| `npm run test:cov` | 0 | 45 files, 287 tests; 85.84 lines / 78.18 branches |
| `npm run build` | 0 | 2.00 s; one existing chunk-size warning |

The three lint warnings are the baselined TD-40 findings; none is in the changed admin
files.

## Targeted tests

`npx vitest run src/pages/admin/LibraryPage.test.tsx src/pages/admin/libraryUtils.test.ts src/pages/admin/PhotosPage.test.tsx`
→ 3 files, 37 tests passed.

- `LibraryPage › updates the folder count and target album immediately after a bulk move`
  selects two root photos, drags them onto *Cities*, and asserts, with no call to
  `loadAlbums`/`loadPhotos` after the move, that the folder reads `2 photos`, both photos
  leave the root view, and both are present when the folder is opened.
- `LibraryPage › moves the whole selection from the photo context menu` asserts the
  context-menu move sends both selected photos and updates the folder count.
- `libraryUtils › applyAlbumPhotoMove` covers a normal move, a cover photo moving out, a
  photo already in the album, and unrelated albums.
- The existing `PhotosPage › updates album counts immediately after a bulk move` still
  passes after the helper was extracted to `libraryUtils.ts`.

## Trace of the reported path

1. `LibraryPage.movePhotosToPath` sends one `PUT /api/photos/{id}` per selected photo.
2. Each response replaces the photo record, so `currentPhotos` (filtered by `albumId`)
   updates immediately: moved photos leave the source folder and are present in the target.
3. The same response is applied through `applyAlbumPhotoMove`, so the album tile's
   `photosCount` and empty-cover state change in the same render, without `refresh()`.

Before this change step 2 happened but step 3 did not, which is why the folder counts (the
visible album state) stayed stale until the owner pressed Refresh.
