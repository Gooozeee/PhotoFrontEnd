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
| `npm run test:cov` | 0 | 45 files, 293 tests; 85.99 lines / 78.37 branches |
| `npm run build` | 0 | 2.08 s; one existing chunk-size warning |

The three lint warnings are the baselined TD-40 findings; none is in the changed admin
files.

## Targeted tests

`npx vitest run src/pages/admin/LibraryPage.test.tsx src/pages/admin/libraryUtils.test.ts src/pages/admin/PhotosPage.test.tsx src/components/admin/ContextMenu.test.tsx src/components/admin/FolderTree.test.tsx`
→ 5 files, 55 tests passed.

- `LibraryPage › updates the folder count and target album immediately after a bulk move`
  selects two root photos, drags them onto *Cities*, and asserts without a page reload that
  the folder reads `2 photos`, the placeholders become the server-returned cover thumbnail,
  the status live region says `Moved 2 photos`, both photos leave the root view, and both
  are present when the folder is opened.
- `LibraryPage › moves the selection from the keyboard-friendly move control` performs the
  same move through the toolbar `Move selected...` select.
- `LibraryPage › moves the whole selection from the photo context menu` asserts the
  count-labelled context menu sends both selected photos and updates the folder count.
- `LibraryPage › treats an album named like the no-album sentinel as an album` proves the
  toolbar value namespace cannot collide with a real album name.
- `LibraryPage › keeps the moves that succeeded when a later bulk move fails` asserts the
  first photo is in the target album, the second stays in the source, the error is in the
  `alert` region, and the tile shows the server-only cover thumbnail (`photo-9`), which the
  optimistic path cannot produce. The move controls are released before the reconciliation
  fetch, so a stalled albums request cannot block a retry.
- `libraryUtils › applyAlbumPhotoMove` covers a normal move, a cover photo moving out, a
  photo already in the album with and without a cover, and unrelated albums.
- The existing `PhotosPage › updates album counts immediately after a bulk move` still
  passes after the helper was extracted to `libraryUtils.ts`.

## Trace of the reported path

1. `LibraryPage.movePhotosToPath` sends one `PUT /api/photos/{id}` per selected photo.
2. Each response replaces the photo record, so `currentPhotos` (filtered by `albumId`)
   updates immediately: moved photos leave the source folder and are present in the target.
3. The same response is applied through `applyAlbumPhotoMove`, so the album tile's
   `photosCount` changes in the same render.
4. After the batch (including after a partial failure) one `loadAlbums()` reconciles the
   server-owned covers and counts, replacing only those fields so a concurrent rename or
   publish is not reverted; the controls are enabled before that fetch starts. The tile renders the moved photo's cover thumbnail, and a
   source cover the server reassigned is corrected. No manual Refresh is needed. A failed
   reconciliation keeps the optimistic counts.

Before this change step 2 happened but steps 3 and 4 did not, which is why the folder counts
and covers (the visible album state) stayed stale until the owner pressed Refresh.

## Review findings actioned

- UI P1: destination cover was not rendered because only `coverPhotoId` changed; the
  album reconciliation now supplies `coverThumbnailUrl`, asserted in the bulk-move test.
- UI P1: the status was not announced; the banner is now an always-present live region with
  `role="status"` / `role="alert"` and `aria-atomic`.
- UI P1: bulk move was unreachable by keyboard/touch; the toolbar `Move selected...` select
  uses the same `movePhotosToPath` path and is tested.
- UI P1: the longer move submenu could run past the viewport and the folder-tree count was
  3.9:1 at 10 px. `ContextMenu` is capped and scrolls with the menu kept open, and re-clamps when its
  labels change even at the same item count; the tree count is 11 px at `text-white/70`.
  New ContextMenu tests hold the inner-scroll/page-scroll split and the content-growth
  re-clamp.
- UI P2 / security P3: the context-menu labels carry the selection count, the album fetch
  replaces the locally guessed cover state as the source of truth, and the toolbar move
  values are namespaced so an album cannot collide with the "No album" sentinel.

Deferred for the owner (to become `TECH_DEBT` rows at merge): the pre-existing stale counts
after editing a photo's album in the editor (`savePhoto`) and after deleting selected photos,
the in-progress counter and undo in the UI review P2 list, and the full-record `PUT` payload
that can overwrite a concurrent metadata write (security S-1). These are outside the
bulk-move slice.
