# PHOTO-54 — post-upload metadata review flow

**Date:** 2026-12-04
**Ticket:** `Gooozeee/PersonalKnowledgeBase#54` (relates to #4)
**Repo:** `PhotoFrontEnd` (this branch)
**Branch:** `feat/photo-54-upload-review`
**Gate:** `npm run verify`

## Goal

Turn the existing post-upload hand-off into a real review flow: a finished batch opens
`/admin/photos?review=<ids>` in **review mode**, where the batch's photos can be walked
one at a time, description/tags/album edited, and one album assigned to the whole batch,
without losing the batch and without hunting through the whole library.

## What already exists (baseline, `origin/main` `02c2949`)

- `UploadPage` navigates to `/admin/photos?review=<id,id,…>` once every file in a batch
  succeeded and queues AI metadata (`UploadPage.tsx:244`).
- `PhotosPage` reads `review`, picks the **first id in query order** and opens that
  photo's editor (`PhotosPage.tsx:50-58`, `135-147`).
- The editor already writes description, tags, album, location, camera, taken-at and the
  technical fields through `PUT /api/photos/{id}`. Album counts/covers are reconciled by
  `applyAlbumPhotoMove`.

## Gap

1. Review mode is invisible: nothing says "this is the batch you just uploaded", there is
   no position, no next/previous, and closing the editor loses the batch entirely.
2. Album placement is per photo only; a 30-photo batch needs 30 identical moves.
3. There is no saved/reviewed progress, so the user cannot tell what is left.

## Slices

### Slice 1 — review session state

`PhotosPage` derives `reviewBatch` from the ids in `?review=` that exist in the loaded
library, keeping query order (so the upload queue order survives). `selectedPhotoId` stays
the single source of truth for the current photo; the position is its index in the batch.
A batch that loads while the query is present selects the first photo once, keyed by the
batch ids, so refreshes do not re-select. Opening another grid tile inside review mode is
allowed and does not change the batch.

### Slice 2 — review controls

- Page-level `ReviewProgressBar` (`src/components/admin/ReviewProgressBar.tsx`), shown
  while the batch exists and the editor is closed: "N of M photos reviewed", *Continue
  review*, *Finish review*.
- The editor gains, only in review mode: `Review photo · {position} of {total}` in the
  heading, *Previous*/*Next*, *Finish review*, and an **Album for the uploaded batch**
  select that moves every photo in the batch in one action (reusing one shared
  `movePhotosToAlbum` helper; `bulkMove` now calls it too, so there is one move loop).
- The submit row becomes *Save* plus *Save and next* (last photo: *Save and finish*).
  Save keeps the position; Save-and-next marks the photo reviewed and advances; on the
  last photo it saves and leaves review mode.
- Reviewed progress means "handled": saved, moved, or cleared for that photo. The batch
  album select is album cleanup only and deliberately does **not** mark the batch
  reviewed, because descriptions and tags may still be untouched.
- *Finish review* clears the query (`navigate('/admin/photos', { replace: true })`) so a
  refresh does not reopen the batch, and closes the editor. The editor takes focus when
  it opens, traps Tab, and closes on Escape, so the dialog is genuinely modal.
- After a batch album is applied, the open editor's Album field follows the photo's new
  album (the field is keyed on the photo and its album), and a later Save reconciles the
  album counts from the value it replaced.

### Slice 3 — tests and evidence

`PhotosPage.test.tsx` covers: opening the batch at position 1, next/previous bounds,
save-and-next advancing with the edited payload, batch album assignment in one call per
photo with reconciled counts, finish clearing review mode, and the last-photo
save-and-finish path. `ReviewProgressBar.test.tsx` covers the progress copy, its buttons
and the saving disabled state.

Proof: `npx vitest run src/pages/admin/PhotosPage.test.tsx src/components/admin/ReviewProgressBar.test.tsx`,
then `npm run verify`.

### Slice 4 — UI review

The surface renders, so the Impeccable critique/audit and screenshots at 390 px and
1440 px follow the repo's `UI_REVIEW.md` gate (no server needed: the page is driven with
stubbed `/api` responses).

## Risks and rollback

- **Batch moved by a concurrent tab:** the batch is a list of ids from the query; a photo
  deleted elsewhere is skipped by the `reviewBatch` filter, and the counts come from the
  filtered list.
- **Partial failure on batch album:** the move loop commits each photo as its `PUT`
  resolves, so a failure half-way leaves the photos already moved showing their new album
  and the rest untouched. The first failure stops the loop and surfaces the API error;
  retrying is idempotent (full payload). Progress and undo for long batches are TD-58.
- **Rollback:** revert the branch; `/admin/photos?review=` still opens the first photo,
  which is the shipped behaviour.
