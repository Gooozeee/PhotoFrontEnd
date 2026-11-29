# Lint debt, slice 1 — mechanical findings

**Date:** 2026-11-29
**Branch:** `chore/lint-mechanical`
**Follows:** F-01 (`Platform/FACTORY_HANDOVER.md`), TD-26…TD-29, TD-32

## Goal

Clear the findings that need no behaviour change: 24 of the 52 baselined warnings, and lower
the `--max-warnings` ceiling from 52 to 28 so the gate ratchets.

## Slices in this PR

1. **`no-unused-vars` (13 → 0)** — removed the unused `AnimatePresence` import, the dead
   `unitWidth` / `unitHeight` / `useUnitSizing` props (and their three call sites), the unused
   `DragPayload` type import and `event` parameter, and the unused test locals.
2. **`no-explicit-any` (6 → 0)** — the six mock-component casts now carry explicit prop types.
3. **`img-redundant-alt` (1 → 0)** — the hero switcher says `Highlight N` instead of `Image N`,
   which screen readers no longer announce twice.
4. **`only-export-components` (4 → 0)** — `clampCaption` moved to `src/utils/clampCaption.ts`
   and the thumbnail-size helpers to `src/components/admin/thumbSize.ts`, so both component
   files export a component only. Fast refresh stops full-reloading them.

Deliberately not touched: the 28 hook and a11y findings, which change behaviour and need their
own tests (slices 2 and 3).

## Proof

| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | 0 | 0 errors |
| `npm run lint` | 0 | 0 errors / 28 warnings (was 52) |
| `npx vitest run` | 0 | 45 files, 261 tests |
| `npm run test:cov` | 0 | 86.44 / 77.18 / 71.19 |
| `npm run build` | 0 | built |
| `npm run verify` | 0 | all four |

The 261 tests are unchanged in count, which is the point: this slice is a refactor plus a
display-string fix, not a behaviour change.

## Risks and rollback

- The prop removal touches three call sites (`SingleAlbumPage`, `GalleryBanner`, the component
  test); `tsc` proves none was missed.
- Alt text changes user-visible string only for assistive technology, and the test asserts the
  new name.
- Rollback: revert the commit; nothing is persisted or indexed differently.
