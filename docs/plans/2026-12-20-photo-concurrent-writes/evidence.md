# Evidence - PHOTO-235 frontend (TD-60, TD-73)

Worktree `worktrees/photofrontend/fix-photo-concurrent-writes`, branch
`fix/photo-concurrent-writes`, from `origin/main` `818ac85`.

## Targeted runs

```
npx vitest run src/pages/admin/api.test.ts src/pages/admin/UploadPage.test.tsx \
  src/pages/admin/LibraryPage.test.tsx src/pages/admin/PhotosPage.test.tsx \
  src/pages/admin/libraryUtils.test.ts
Test Files  5 passed (5)
     Tests  115 passed (115)
```

## Full gate

`npm run verify` (format:check, typecheck, lint, test:cov, build, secret scan), exit 0:

```
Test Files  54 passed (54)
     Tests  466 passed (466)
All files   | 84.72 lines | 73.10 branches | 83.46 functions | 87.23 statements
thresholds | 80 lines | 70 branches | 70 functions | 80 statements
secret-scan: clean (177 source files)
actionlint not installed, skipping
```

## New tests

- `api.test.ts`: the per-file idempotency key is sent, is omitted when absent, and
  `updatePhotoAlbum` sends `PATCH /api/photos/{id}` with `{ albumId }` only.
- `UploadPage.test.tsx`: a failed upload retried from "Retry failed" reuses the same
  `idempotencyKey`.
- `LibraryPage.test.tsx` / `PhotosPage.test.tsx`: moves now go through the album-only patch
  (the existing move, bulk, drag/drop, context-menu and partial-failure tests).

## UI gate

Not applicable: no markup, style, copy or rendered state changed. The move and upload flows keep
their existing UI; only the request shape and the selection intersection changed.
