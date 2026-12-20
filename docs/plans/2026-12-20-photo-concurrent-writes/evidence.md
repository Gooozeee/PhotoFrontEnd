# Evidence - PHOTO-235 frontend (TD-60, TD-73)

Worktree `worktrees/photofrontend/fix-photo-concurrent-writes`, branch
`fix/photo-concurrent-writes`, from `origin/main` `818ac85`.

## Targeted runs

```
npx vitest run src/pages/admin/api.test.ts src/pages/admin/UploadPage.test.tsx \
  src/pages/admin/LibraryPage.test.tsx src/pages/admin/PhotosPage.test.tsx \
  src/pages/admin/uploadIdempotency.test.ts
Test Files  5 passed (5)
     Tests  102 passed (102)
```

## Full gate

`npm run verify` (format:check, typecheck, lint, test:cov, build, secret scan), exit 0:

```
lint: 0 errors, 2 warnings (ceiling 3, pre-existing)
Test Files  55 passed (55)
     Tests  471 passed (471)
All files   | 84.77 lines | 73.12 branches | 83.50 functions | 87.27 statements
thresholds | 80 lines | 70 branches | 70 functions | 80 statements
secret-scan: clean (179 source files)
actionlint not installed, skipping
```

## New tests

- `api.test.ts`: the per-file idempotency key is sent, is omitted when absent, and
  `updatePhotoAlbum` sends `PATCH /api/photos/{id}` with `{ albumId }` only.
- `uploadIdempotency.test.ts`: the key is a UUID, is reused for the same file, differs for
  another file, and is forgotten once the upload succeeded.
- `UploadPage.test.tsx`: a failed upload retried from "Retry failed" reuses the same key.
- `LibraryPage.test.tsx`: a move calls the album-only patch; a photo that left the folder after a
  refresh is not moved; a library upload carries a key.
- `PhotosPage.test.tsx`: a bulk move calls the album-only patch.

## Follow-up recorded, not fixed here

The editor modal still saves every field with one `PUT` (a deliberate full-record edit). Making
that form field-level is a bigger contract change than this ticket; the move and upload paths,
which TD-60/TD-73 name, no longer overwrite a concurrent metadata write.

## UI gate

Not applicable: no markup, style, copy or rendered state changed. The move and upload flows keep
their existing UI; only the request shape and the selection intersection changed.
