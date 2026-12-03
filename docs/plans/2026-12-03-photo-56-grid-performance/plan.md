# PHOTO-56 — keep the photo grid fast as the library grows

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#56`
**Repo:** `PhotoFrontEnd` (this branch)
**Branch:** `feat/photo-56-grid-performance`
**Gate:** `npm run verify`

## Goal

The public album grid must load photos in bounded chunks, keep scrolling and
navigation responsive as albums grow, and load images without layout jumps. The
admin asset manager loads the whole library from `/api/admin/photos`; that route
has no paged variant in the backend, so it is out of this frontend-only slice and
noted as a follow-up rather than half-fixed here.

## Measured baseline (3 Dec 2026)

- `GET /api/albums/published` returns 7 albums; the largest is 24h Le Mans with
  **35** photos and Malta with **38**, so no album is slow today. The ticket is
  about the shape of the code when they are 10× larger.
- The paged API already exists: `useImageGallery` requests
  `/api/albums/{id}/photos?offset=0&limit=24` and appends one page at a time;
  `SingleAlbumPage` triggers `loadMore` from an `IntersectionObserver` with a
  300 px root margin (`covers PHOTO-56 AC1 already`).
- What is still unbounded:
  - every loaded photo becomes a `motion.div` plus `<img>` in the DOM, wherever it is
    in the viewport;
  - the print tile renders `<img className="h-auto w-full">`, so a tile has **no
    intrinsic height** until the preview decodes;
  - the grid is a CSS multi-column container (`columns-1 sm:columns-2 …`), and CSS
    multi-column **rebalances every column whenever the container grows**. Paging
    in new photos therefore moves photos that were already on screen. On a
    synthetic 1,000-photo album the first 48 tiles moved by up to **17,687 px**
    (27 of 48 changed position) after ten scroll-to-bottom steps;
  - the `IntersectionObserver` fires only 300 px before the bottom, so a slower
    connection can reach the end of the loaded chunk before the next page starts;
  - a 12-tile skeleton grid is inserted below the photos for every `loadingMore`,
    then removed — a second visible jump.
- `useImageGallery` already dedupes inflight requests and appends without
  duplicates; that behaviour stays.

## Slices

### Slice 1 — stable, append-only columns

`src/utils/albumColumns.ts` deals photos into explicit columns: each photo goes
to the column with the smallest accumulated aspect weight, and `resolveAlbumColumnCount`
keeps the old album-size tiers — up to 2 columns at `sm` for four photos or fewer,
3 at `lg` for six, 3 at `md` for ten, 4 only above ten. `useAlbumViewportTier`
resolves the viewport tier at the same 640 / 768 / 1024 px steps Tailwind used,
via `matchMedia`, and re-deals when a breakpoint is crossed.

A greedy pass over a prefix decides every row before later rows exist, so
**appending a page never moves a photo that is already rendered**.

`SingleAlbumPage` renders one flex column per bucket instead of a CSS
`columns-*` container. The photo order inside a column stays chronological and
the printed caption index keeps using the global photo index.

Proof: `npx vitest run src/utils/albumColumns.test.ts src/hooks/useAlbumViewportTier.test.ts`
(the column and max-width table is pinned for 0–24 photos at every breakpoint).

### Slice 2 — reserve the tile box and skip offscreen paint

`SingleAlbumImage` gains optional `imageWidth` / `imageHeight` props and renders
the print image inside a `.album-tile-frame` box whose `aspect-ratio` comes from
the API metadata. The frame is listed in `src/index.css` with
`content-visibility: auto` and `contain-intrinsic-size: auto 320px`: browsers skip
layout/paint for frames far outside the viewport, the aspect-ratio box keeps its
height, and the `contain-intrinsic-size` keeps a no-dimensions fallback tile from
collapsing to 0 px while it is offscreen. The image fades in on `load` (or
`error`), the component already tracks `imageLoaded` for the other variants, and
before that the frame shows the neutral paper background, so nothing jumps.

When the API gives no usable dimensions the component keeps the old
`h-auto w-full` flow, so the layout matches the current behaviour.

Proof: `npx vitest run src/components/SingleAlbumImage.test.tsx`.

### Slice 3 — ask for the next page earlier, without a skeleton jump

`SingleAlbumPage` passes `img.width` / `img.height` to the tile, widens the
load-more root margin from 300 px to **900 px** (about one tile row before the
bottom), and stops inserting the 12-tile skeleton grid for `loadingMore` (the
existing "Loading more photos…" line is the feedback). The initial-load skeleton
stays.

Proof: `npx vitest run src/pages/SingleAlbumPage.test.tsx`.

### Slice 4 — honest paging states

The UI gate found the paging states were still lying: counts and the printed index came
from the loaded page (24) instead of the album (38), a failed later page silently kept
"Loading more" and re-fired the observer, the initial skeleton was a different
composition from the grid, and the tile's metadata failed AA. This slice:

- labels the section and the tile index with `totalCount` and resolves the column tier
  from the album total, so a page size of ten or less could not re-deal the grid;
- renders a mid-pagination failure above the sentinel with **Try again**, stops the
  observer while `error` is set, and marks the loading line `role="status"`;
- renders the skeleton on the same flex columns, max width and portrait placeholders;
- moves the muted metadata to `text-black/60` (5.3:1) at 11 px and warms the empty mat;
- pre-triggers the tile reveal at `600px` so the first row is painted at the fold, and
  adds `motion-reduce:transition-none` to the image fade;
- adds the empty state ("No photographs in this album yet.");
- gives the lightbox the album total and asks for the next page at the edge of the
  loaded set instead of wrapping to photo 1, and raises both retry buttons to a 44 px
  hit area.

The dead `getAlbumGridLayout` helper is deleted; `resolveAlbumMaxWidthClass` now lives
beside the column resolver, so no unused `columns-*` CSS ships.

Proof: `npx vitest run src/pages/SingleAlbumPage.test.tsx` (mid-pagination retry, total
labels, skeleton columns, empty state) and the browser walk in `evidence.md`.

## Non-goals

- DOM recycling (unmounting tiles that scroll far away). The columns would stay
  stable, but remounting an `<img>` re-decodes and can flicker while scrolling
  back up; `content-visibility: auto` already skips offscreen paint, and the
  columns keep the mount count to what the reader has actually paged in.
- Admin `/admin/photos` and `/admin/library` still fetch the full library because
  `GET /api/admin/photos` has no `offset`/`limit`. That needs a backend slice; it
  is recorded as a follow-up, not claimed here.
- Lightbox, hero and thumbnail variant rules from PHOTO-67 are untouched.

## Gate

```bash
npm run verify
```

Coverage must stay at or above 80 % lines / 70 % branches; the ceiling is 3 lint
warnings (TD-40).
