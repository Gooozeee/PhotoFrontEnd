# Evidence — tag filtering (#13)

Branch `feat/photos-tag-filter`, worktree `~/Dev/worktrees/PhotoFrontEnd/photos-tag-filter`,
from `origin/main` at `24c0934`. PR #139.

## Gates

```
$ npx vitest run src/pages/admin/libraryUtils.test.ts src/pages/admin/PhotosPage.test.tsx
Test Files  2 passed (2)
Tests       56 passed (56)

$ npm run verify
EXIT:0
format:check 0 · typecheck 0 · lint 0 (0 errors, 2 warnings, ceiling 3) · deadcode (knip) 0
Test Files  55 passed (55)
Tests       482 passed (482)
All files   85.05 lines | 73.54 branches | 84.01 functions | 87.52 statements
           (thresholds 80 / 70 / 70 / 80)
build 0 · secret-scan clean · actionlint not installed, skipped
```

No threshold was changed.

## What the tests cover

- `libraryUtils.test.ts`: case-insensitive normalization for photo and selected
  tags, one count per photo, frequency-then-label ordering, blank tags ignored,
  AND matching.
- `PhotosPage.test.tsx`: chips render with counts and `aria-pressed`, a chip
  filters the grid and toggles off, "Clear tags" resets, two chips require both
  tags, the tag filter composes with album and search (an out-of-scope selected
  tag stays as a zero-count chip), the empty album explains itself and links back,
  a tag change clears the selection, and 13 tags collapse to 12 with a "Show all"
  toggle that keeps a selected tag visible when collapsed.

## Reviews

- Code review (independent, fresh context): APPROVE WITH FOLLOW-UPS, no P0/P1;
  the follow-up commit 830f0ac addressed the P2 test and the P3s, and a second
  pass on that incremental diff also returned APPROVE WITH FOLLOW-UPS with no
  P0/P1 (its last P2 test gap and P3 copy nit are in the final commit).

## UI review (Impeccable, 390 and 1440)

Harness: the real `PhotosPage` with fixture photos and a patched fetch, served
by Vite; screenshots in `/tmp/opencode/tag-filter-{390,1440}-*.png`. The installed
CLI is 0.1.25 (`detect` only; TD-266), so the critique/audit reasoning was done
from the screenshots and code. Verdict on the first pass: FAIL, one P1.
Re-review after the fixes: PASS, no open P0/P1 (critique 35/40, audit 18/20).

- P1 idle chip count at `text-white/45` measured 4.43:1 → raised to
  `text-white/55`.
- P2 facet counts were library-wide → now scoped to album + search, with a
  selected out-of-scope tag kept as a zero-count chip.
- P2 the tag block was 406 px tall at 390 px → one horizontally scrolling chip
  row below `md`, wrapping grid at `md+`.
- P2 chips used the UA focus ring → `focus-visible` ring matching the admin pages.
- P2 empty-state copy blamed inactive filters → "No photos in this album." plus
  "Show all photos" when nothing is filtered.
- P3: the visible count is `aria-live="polite"`, "Show all" has `aria-controls`,
  and the selected summary is short enough to keep "Clear tags" on one line.
- `impeccable detect`: overused-font (existing Space Grotesk), kicker-above-heading
  (`AdminShell`) and nested-cards (existing admin stack) dismissed as pre-existing,
  none introduced by this diff.
