# Lint debt, slice 2b — discovery hooks

**Date:** 2026-11-29
**Branch:** `chore/lint-request-state`

## Goal

Clear the two `useDiscovery` findings by deriving the empty state instead of resetting it
inside the effect, and lower the ceiling from 11 to 9.

## Change

`useSimilarPhotos` returned `photos`, `loading` and `error` straight from state, so an
effect had to clear all three when the photo id went away. The effect now returns early and
the hook derives the empty answer:

```ts
return {
  photos: photoId ? photos : [],
  loading: photoId ? loading : false,
  error: photoId ? error : null,
};
```

`usePhotoSearch` had the same shape for a query shorter than `minQueryLength`; it now
derives `results: []`, `loading: false`, `error: null` and `searched: false` at the return
instead of writing them from the effect.

No cache, fetch, debounce or reconnect behaviour changed.

## Proof

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | 0 errors / 9 warnings (was 11) |
| `npx vitest run` | 0 | 262 tests |
| `npm run test:cov` | 0 | 86.34 / 77.56 / 71.03 |
| `npm run verify` | 0 | all four |

## What is left (3)

- `useImageGallery.ts:206` — `load()` resets seven pieces of state synchronously from the
  mount effect. The honest fix is a request key so `loading` is derived and the reset is a
  render-phase adjustment; it needs its own tests because the hook owns pagination.
- `UploadPage.tsx:164/170` — the upload queue is a state machine inside an effect; moving
  orchestration into a reducer changes upload sequencing and needs focused tests.

Both are recorded in `TECH_DEBT` (TD-40) with the counts and the approach.

## Rollback

Revert the commit; the hooks keep their public return shape.
