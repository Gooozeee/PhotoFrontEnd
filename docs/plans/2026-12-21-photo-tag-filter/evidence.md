# Evidence — tag filtering (#13)

Branch `feat/photos-tag-filter`, worktree `~/Dev/worktrees/PhotoFrontEnd/photos-tag-filter`,
from `origin/main` at `24c0934`.

## Gates

```
$ npx vitest run src/pages/admin/libraryUtils.test.ts
Test Files  1 passed (1)
Tests       21 passed (21)

$ npx vitest run src/pages/admin/PhotosPage.test.tsx
Test Files  1 passed (1)
Tests       33 passed (33)

$ npm run verify
EXIT:0
format:check 0 · typecheck 0 · lint 0 (0 errors, 2 warnings, ceiling 3) · deadcode (knip) 0
Test Files  55 passed (55)
Tests       480 passed (480)
All files   84.93 lines | 73.46 branches | 83.77 functions | 87.41 statements
           (thresholds 80 / 70 / 70 / 80)
build 0 · secret-scan clean (177 source files) · actionlint not installed, skipped
```

No threshold was changed.

## What the tests cover

- `libraryUtils.test.ts`: case-insensitive normalization, one count per photo,
  frequency-then-label ordering, blank tags ignored, AND matching.
- `PhotosPage.test.tsx`: chips render with counts and `aria-pressed`, a chip
  filters the grid and toggles off, two chips require both tags, the tag filter
  composes with album and search, "Clear tags and search" resets the empty
  state, a tag change clears the photo selection, and 13 tags collapse to 12
  with a "Show all" toggle.
