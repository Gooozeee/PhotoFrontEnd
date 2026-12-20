# PHOTO-234 admin counts, context menu, rating badge - evidence

Branch `fix/photo-234-admin-counts-menu`, worktree `~/worktrees/PhotoFrontEnd/photo-234`,
based on `origin/main` (`d564e83`, #124 merged). Debt rows: `Platform/TECH_DEBT.md` TD-57,
TD-59. Plan: [plan.md](plan.md).

## Fixed

| Item | File | Change |
| --- | --- | --- |
| Folder counts stale after an editor album change (TD-57) | `src/pages/admin/LibraryPage.tsx` | `savePhoto` applies `applyAlbumPhotoMove(current, editorPhoto.albumId, updated.albumId, updated.id)`, the same reconciliation the bulk move uses. |
| Folder counts and covers stale after a delete (TD-57) | `src/pages/admin/LibraryPage.tsx`, `src/pages/admin/PhotosPage.tsx` | New `applyAlbumPhotoRemoval` in `libraryUtils.ts` decrements each album's `photosCount`, clears `coverPhotoId`/`coverPhotoUrl`/`coverThumbnailUrl` when the cover was deleted, clamps at 0; both `deleteSelectedPhotos` call it. |
| Context menu can end below the fold (TD-59) | `src/components/admin/ContextMenu.tsx` | `createPortal(..., document.body)`: no more inherited 24 px `space-y-6` margin on the fixed menu. |
| One live region swaps `role`/`aria-live` (TD-59) | `src/pages/admin/LibraryPage.tsx`, `src/pages/admin/PhotosPage.tsx` | Permanent `role="status"` (polite) and `role="alert"` (assertive) regions; the error goes only to the alert and the message only to the status. |
| Rating badge unreadable (TD-59) | - | Already 11 px since #120 (`6d4d3cf`); verified in the browser at 11 px, no change needed in this slice. |

## Gates (`npm run verify`, exit 0)

```
format:check 0 | typecheck 0 | lint 0 errors (2 warnings, ceiling 3) | test:cov 0 | build 0 | secret-scan clean (176 files)
54 test files, 465 tests passed
coverage: 84.76 statements / 73.15 branches / 83.51 functions / 87.29 lines
          (thresholds 80/70/70/80 - unchanged, ratchet untouched)
```

## Visual gate (Playwright/Chromium, 390 and 1440)

Dev server `:4317` with dummy Supabase env; admin session, albums and photos mocked in the
script (`/tmp/opencode/ui-review/photo-234/check.cjs`). Screenshots opened, in
`/tmp/opencode/ui-review/photo-234/`:

- `library-390-menu.png` - context menu open on a photo: parent is `document.body`,
  `margin-top: 0px`, rect bottom 819 of a 844 viewport, fully visible.
- `library-1440-menu.png` - same at desktop: parent body, margin 0, bottom 881 of 900.
- `library-390-root.png`, `library-1440-root.png` - folder tiles and counts at both widths.
- `library-390-saved.png` - the editor after changing Album to Cities: the status region
  reads "Photo saved", the alert region is empty.
- `library-390-after-delete.png` - after deleting the photo inside Cities.

Measured with `report.json`:

- Rating badge `8/10`: `font-size: 11px`, white/80 on black/65.
- Live regions: at mount both exist and are empty; after a save `status: ["Photo saved"]`,
  `alert: [""]`.
- Counts: Travel `1 photo` -> `0 photos` after the save, Cities `0` -> `1 photo` -> `0 photos`
  after the delete.
- No console errors, no page errors, no failed requests,
  `scrollWidth === innerWidth === 390`.
- Menu rows are 44 px; the menu is portaled, so the `space-y-6` margin is gone at both widths.

## UI review - admin Library surface (Impeccable critique + audit)

Verdict **PASS WITH NOTES**, 8/10 after the re-check. Detector
(`impeccable detect --json --changed`): `[]`, 0 findings, 0 confirmed, 0 dismissed.

- **P1 (fixed):** the save error landed in the page-level alert, which the editor overlay covered
  (`elementFromPoint` returned the form; nothing visible at 390). Fixed by moving the permanent
  status/alert pair into `PhotoEditorModal`, right above Save, while the editor is open. Re-check:
  the alert is inside the dialog, 592.5-646.5 of 844, `covered: false`, `elementFromPoint` hits it.
- **P1 adjacent (fixed):** opening the editor from "Edit metadata" restored focus to the card
  behind the modal. Fixed by focusing the editor's first field on mount (after the menu cleanup).
- **P2 fixed:** menu rows 36 -> 44 px; "Deleted 1 photos" pluralized; `applyAlbumPhotoMove` keeps
  the stale cover URL (fixed with the code review).
- **P2 recorded, not fixed:** the raw `Request failed with 500` is the app-wide `adminFetch`
  convention (asserted by existing tests in `api.test.ts`, `PhotosPage.test.tsx`,
  `MetadataQueuePage.test.tsx`); a friendly rewrite belongs to the API error handling.
- **P3 recorded:** the "Taken at" input shows the raw ISO string while "Detected metadata" is
  localized; a queued scroll event can close the menu right after it opens (reproduced by
  Playwright's scroll-into-view, not by a real user scroll); a dialog opened from the menu has no
  focus trap (`AlbumDialog` never takes focus either).
- States unverified: touch long-press, permission-denied, loading skeleton.

## Code review

Independent `review` subagent on `origin/main...1674fa8`: **APPROVE WITH NOTES**, no P1.
Follow-up review on `1674fa8..bb23295`: **APPROVE WITH NOTES**, no P1; its P2 (focus restore
scrolling the page back after a scroll-dismiss) was fixed in `de76b56` with
`focus({ preventScroll: true })` and no restore after a scroll/outside-pointer close.

- P2 fixed: `UploadPage` now reconciles album counts after an upload.
- P2 fixed: `applyAlbumPhotoMove` clears the cover URL and thumbnail with the id.
- P3 recorded: `PhotosPage` mounts one live-region pair per `StatusMessage` (the branches are
  mutually exclusive today); `AlbumDialog` has no focus trap.
- Security checklist (no trust boundary crossed): no new input, no new reads/writes, no secrets,
  no HTML injection (`createPortal` only relocates a node), the same error text reaches assistive
  tech as before.

Rollback: revert the merge commit; client-side state and DOM placement only, no migration, no
deploy dependency.
