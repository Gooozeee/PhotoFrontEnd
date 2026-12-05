# PHOTO-54 — evidence

**Date:** 2026-12-04
**Ticket:** `Gooozeee/PersonalKnowledgeBase#54`
**Branch:** `feat/photo-54-upload-review` (base `origin/main` `02c2949`)
**Gate:** `npm run verify`

## Commands

| Command | Exit | Result |
|---|---|---|
| `npm run format:check` | 0 | all files formatted |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | 0 errors / 2 warnings (TD-40 ceiling 3; both pre-existing) |
| `npm run test:cov` | 0 | 51 files, 424 tests; **89.10 lines / 81.22 branches** (gate 80/70) |
| `npm run build` | 0 | built in ~2 s; one existing chunk-size warning |

Baseline on the same checkout before the branch: 50 files, 390 tests, 88.59 / 80.66.
The branch adds 34 tests (+1 file) and loses no coverage. These numbers are from a clean
detached worktree at the branch head (`/tmp/opencode/photo54-clean`, node_modules shared
read-only), so the temporary harness files are not in the measurement.

Focused proof:

```bash
npx vitest run src/pages/admin/PhotosPage.test.tsx src/components/admin/ReviewProgressBar.test.tsx
# 31 tests, exit 0
```

## Negative proof

Review order is the upload order, not server order. Replacing the `reviewBatch`
mapping (query-id order) with a `photos.filter(...)` pass makes five tests fail with
`waterfall.jpg` missing where the batch expects it, `Tests 5 failed | 12 passed`. The
mapping was restored and rerun: 17 passed. In the review round a second negative proof
came from the reviewer's scratch test: with the Album field unkeyed, applying a batch
album and then saving sent `albumId: album-1`; it now sends `album-2`.

## What changed

- `PhotosPage` derives a `reviewBatch` from `?review=` (de-duplicated), tracks position
  from `selectedPhotoId`, and adds review-only controls: previous/next, finish, a batch
  album select, save/save-and-next (last photo: save-and-finish), and reviewed progress.
  Reviewed means the photo was saved or moved; a batch album is album cleanup only.
- `movePhotosToAlbum` is now the single album-placement loop for bulk move, single move
  and batch review (album creation still has its own create-then-move path), so those
  three reconcile album counts and covers the same way, and each result is committed as it
  resolves.
- `AdminShell` accepts an optional `banner` slot rendered under the nav (above the stats),
  so the review bar is on screen at 390 px instead of below the stat cards.
- The review editor's submit row is sticky at the bottom of the scrollable panel, so
  Save/Save-and-next stay reachable at 390 px on the long metadata form.
- The page message block is the live region (`status` / `alert`), so saving and advancing
  announces the new position.
- The editor is now genuinely modal: it takes focus when it opens, keeps Tab inside,
  closes on Escape, and reconciles album counts when a save changes the album.

## Rendered result

Screenshots are from a temporary harness page (not committed) that renders `PhotosPage`
against stubbed `/api/albums`, `/api/admin/photos` and `PUT /api/photos/{id}` responses,
so no admin session or backend was involved. Playwright 1.65.2 (chromium-1255) at
390×844 and 1440×900; zero console errors in both runs.

| State | 390 | 1440 |
|---|---|---|
| Review editor, photo 1 of 4 | `screenshots/review-editor-390.png` | `screenshots/review-editor-1440.png` |
| Batch album applied to all 4 (still 0 reviewed) | `screenshots/review-batch-album-390.png` | `screenshots/review-batch-album-1440.png` |
| Save and next advanced to 2 of 4 | `screenshots/review-save-next-390.png` | `screenshots/review-save-next-1440.png` |
| Editor closed, progress bar 1 of 4 reviewed | `screenshots/review-bar-390.png` | `screenshots/review-bar-1440.png` |

Exploration path: open the batch → apply one album to the batch → save and next →
close the editor → read the progress bar. Every step was clicked in the browser, not
only rendered.

UI review round 1 returned BLOCKED with three P1s, all fixed in `050ffba`:
feedback moved inside the dialog (it rendered behind the overlay), scroll padding on the
dialog so a focused field is never under the sticky save row, and review chrome gated on
batch membership with a "Back to the batch" state for an outside photo. The cheap P2s
from the same report are in the same commit: Finish becomes primary at 100 %, the applied
album stays selected, clear is labelled, batch progress and a loading banner exist, 44 px
touch targets, `text-white/50` metadata labels, and body scroll lock while the dialog is
open. Re-checked in the browser at 390 and 1440: no dialog control is obscured by the
sticky row under real focus, the out-of-batch photo shows "Edit photo" with no batch card,
and the page behind the modal no longer scrolls.

Round 2 found the feedback was still off-screen once the form was scrolled (it sat at the
top of the scroll container) and that the body-only scroll lock did nothing because
`index.css` clips `html` overflow. Both are fixed in `c2a5dfa`: while the review editor is
open the status block lives in the sticky footer, the dialog resets to the top on every
photo change, `documentElement` is locked alongside `body`, and the panel has
`overscroll-contain`. Browser check at 390 and 1440: after scrolling to the bottom,
Save shows "Photo saved" at y=371/503 and it is the hit-tested element; Save and next lands
at `scrollTop` 0 with the header at the top; a wheel past the dialog leaves `window.scrollY`
at 0 and it is still 0 after Close. The all-unknown-ids batch now shows "This upload batch
is no longer available" with *Back to all photos*.

Round 3 passed the two blockers and found two P2s, both fixed in `a36ed35`: the
missing-batch banner was also rendering behind an open review (now gated on an empty batch
and no open editor), and the out-of-batch save confirmation sat at the top of the scrolled
form (now next to *Save photo*; browser check at 390/1440 has "Photo saved" at y=401/533,
hit-tested to itself). Known follow-ups, not blocking: the sticky footer overlaps the first
form row at rest on a tall viewport (focus is never obscured), confirm-on-finish/clear and
a dirty-form guard, "Apply to all 1" wording, and 44 px for the form controls and
quick-move buttons (24 px AA passes). The 10 px album/tile badges are pre-existing detector
findings.
