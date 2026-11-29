# Lint debt, slice 2 — hook correctness

**Date:** 2026-11-29
**Branch:** `chore/lint-hooks`
**Follows:** F-01, slice 1 (`chore/lint-mechanical`)

## Goal

Clear 17 of the 22 remaining hook findings without changing what the UI does, and lower
the ceiling from 28 to 11.

## What changed

| File | Finding | Fix |
|---|---|---|
| `ImageModal.tsx` | `handleClose` used before declaration, `exhaustive-deps` | `useCallback` above the effect, declared in its deps |
| `ImageModal.tsx` | reset on new `imageUrl` / `photoId` | guarded render-phase adjustment instead of two effects |
| `PhotoSearch.tsx` | `?q=` synced to state in an effect | URL is the render-time source of truth, guarded adjustment on navigation |
| `HighlightsStrip.tsx` | slots seeded in an effect | seeded during render from `photoCount` |
| `SingleAlbumPage.tsx` | 4 memoizations the compiler could not preserve | stable `imageCount` scalar and the setter in deps |
| `useArchiveSeries.ts` | `setLoading(true)` in an effect | initial state is already `loading`; `retry()` owns the reset |
| `AlbumsPage.tsx` | mount effect called a state-setting `refresh` | the effect owns the async load; `refresh` reuses the same `loadAll` |
| `AlbumsPage.tsx` | cover reset in an effect | guarded adjustment on album + cover key |
| `LibraryPage.tsx` | `?review=` opened the editor from an effect | guarded adjustment keyed by the applied review id list |
| `PhotosPage.tsx` | clearing selection on search in an effect | done in the search handler; review link uses the same guarded pattern |

## Proof

| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | 0 | 0 errors |
| `npm run lint` | 0 | 0 errors / 11 warnings (was 28) |
| `npx vitest run` | 0 | 46 files, **262** tests (one new) |
| `npm run test:cov` | 0 | 86.34 / 77.4 / 71.03 |
| `npm run build` | 0 | built |
| `npm run verify` | 0 | all four |

The new test: `LibraryPage` opens the editor for the first photo named in `?review=`, which
was previously untested despite being the path the upload flow navigates to.

Coverage lines dipped 0.10 pp (86.44 → 86.34) because the refactor brought previously
uncovered branches (the mount loader's `cancelled` guards) into the report; the threshold is
80 and no test was removed.

## What is left in this family (5)

Deliberately not rushed here, because each needs a request-state redesign rather than a
local edit:

- `useDiscovery.ts` ×2 and `useImageGallery.ts` — fetching hooks that reset `loading`/data
  synchronously in an effect. The clean fix is a keyed request state so the view derives
  `loading` instead of setting it.
- `UploadPage.tsx` ×2 — the upload queue is a state machine inside an effect; the fix is to
  move orchestration out of the effect (reducer or handler), which changes upload
  sequencing and needs its own tests.

Those five are the next slice; the ceiling of 11 (5 hook + 6 a11y) holds them.

## Risks and rollback

- Behaviour-sensitive changes are the guarded adjustments. Existing tests cover album
  switching, search selection clearing, similar-photo navigation and the new review link;
  all 262 pass.
- Rollback: revert the commit; no data shape, route or API call changed.
