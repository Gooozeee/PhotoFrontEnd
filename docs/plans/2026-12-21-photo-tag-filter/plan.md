# Tag filtering in the admin photo manager (#13)

## Product decisions

The issue leaves four UX questions open. The owner is away, so these are the
defaults this slice ships, each chosen to fit the existing album-first page:

- **What the filter shows:** the tags present in the current album and search
  scope, ordered by how many photos carry them (then alphabetically). The first
  12 are shown; a selected tag is always shown even outside the first 12 (as a
  zero-count chip when it left the scope); "Show all N tags" reveals the rest.
  No curated or "recent" list is invented.
- **Where it lives:** in the Photos content panel, directly under the header row
  that holds the active album name and the search box, and above the bulk action
  bar. Albums stay in the left sidebar; tags are a facet of the photo grid.
- **Shape:** chip toggles, multi-select. Each chip shows the tag and its photo
  count and carries `aria-pressed`.
- **Semantics:** every selected tag must be present (AND), and the tag filter is
  AND-combined with the album filter and the text search. Each added chip
  narrows; counts follow the album and search scope, so a chip does not promise
  photos the grid cannot show. Tags match case-insensitively and a tag repeated
  on one photo counts once.
- **Interaction with "No album" / album-first browsing:** no special case. The
  album filter selects the scope (including "No album"), tags and search narrow
  inside it.
- **Selection safety:** changing the tag filter clears the current photo
  selection, exactly as typing a search does, so bulk actions never act on
  hidden photos.
- **Empty state:** says no photo matches album, tags or search, and offers
  "Clear tags and search" when either is active.
- **No backend change:** the admin photo payload already carries `tags`.

## Slices

1. `src/pages/admin/libraryUtils.ts`: `normalizeTag`, `buildTagFacets`,
   `photoMatchesTags` with unit tests (`libraryUtils.test.ts`).
2. `src/pages/admin/PhotosPage.tsx`: tag state, filtering, chip row, empty
   state; component tests in `PhotosPage.test.tsx`.

## Proof

`npm run verify` (format, typecheck, lint, test:cov at 80/70, build, secret scan,
dead-code gate, actionlint) must exit 0. Then an independent code review of the
diff and an Impeccable UI review at 390 px and 1440 px.
