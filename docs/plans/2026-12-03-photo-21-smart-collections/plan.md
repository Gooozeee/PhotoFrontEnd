# PHOTO-21 — smart collections (surface layer)

**Ticket:** https://github.com/Gooozeee/PhotoFrontEnd/issues/21
**Branch:** `feat/photo-21-smart-collections`
**Proof:** `npm run verify` (format → typecheck → lint → test:cov ≥80/70 → build) and the UI review
gate at 390 px and 1440 px.

## Goal

Surface advisory photo groupings on the public home page from data the archive already stores:
AI-written tags and captions, EXIF timestamps, album context, and the backend's persisted embedding
index (`GET /api/photos/{id}/similar`). No generation, no second AI call, no new source of truth.

## Ground truth checked before planning

- `GalleryPhoto` (`src/hooks/useImageGallery.ts`) already carries `takenAt`, `tags`, `caption`,
  `description`, `location`, `albumId`, `albumName` from `GET /api/albums/{id}/photos`. The backend
  `PhotoDto` also returns `rating`; the frontend type simply omits it today.
- `GET /api/photos/{id}/similar` (backend `PhotoService.GetSimilarAsync`) returns neighbours ordered
  by cosine distance over the persisted `Embedding` column. It is a database read, not an AI call.
- `GET /api/photos/search` does call Gemini to embed the query, so this feature will not use it.
- The public album list has no per-photo metadata and no collection endpoint, so the client reads the
  bounded first page of each published album.

## Non-goals

- No backend or schema change; no new endpoint.
- No client-side AI, no re-embedding, no writes to photos or albums.
- A collection is never presented as an album and never replaces album navigation.
- No infinite archive crawl: album count and photos per album are capped, and loading waits until
  the section is near the viewport.

## Shape

```
published albums ──► first page of each album (persisted metadata)
        │
        ├──► embedding seeds ──► /api/photos/{id}/similar ──► similarity groups
        │
        ├──► timestamp runs (gap ≤ 36 h, ≥ 4 photos) ──► time collections
        │
        └──► saved tags (≥ 4 photos) ──► theme collections
                                  │
                    dedupe + diversify + rank (pure lib)
                                  │
             hidden ids (localStorage) ──► SmartCollections section
```

## Pure ranking layer — `src/lib/smartCollections.ts`

- `buildPhotoVector(photo)` — sparse bag of saved tags (weight 3), location words (2) and
  caption/description words (1); stop words and one/two-letter noise removed.
- `cosineSimilarity(a, b)` — local text similarity, used for the cohesion score of a similarity
  group. When the embedding reads fail, the theme and time collections still surface; there is no
  separate client-side clustering pass.
- Time collections: photos sorted by `takenAt`; a run breaks on a gap over 36 hours or an invalid
  date; runs need 4 photos. Title uses the dominant location plus month/year, otherwise month/year.
- Theme collections: tags attached to at least 4 photos, excluding tags shared by 80 % of the
  loaded sample. Top three by count.
- Similarity collections: one group per embedding seed (`seed + neighbours`), at least 4 resolved
  photos, labelled by shared tags, then album, then "Similar frames".
- Ranking: size, cohesion, rating and recency; dedupe groups with Jaccard ≥ 0.6; take up to two per
  kind first so similarity and time both surface, then fill to the limit (6).
- `rankRelatedAlbums` — albums not already in the collection, requiring at least one shared tag;
  photos taken within ±14 days break ties.

All functions take data as arguments and never fetch; the only clock read is the future-date sanity
bound.

## Data layer — `src/hooks/useSmartCollections.ts`

- `enabled` gates the first request (the component enables it when the section approaches the
  viewport).
- Loads up to 16 published albums (largest first) and up to 60 photos per album, with the existing
  paged-route → unpaged-route fallback. Partial album failures do not fail the section.
- Picks up to 6 seeds (best rated, one per album first) and reads their persisted-embedding
  neighbours. Failed seed requests are skipped.
- Module cache (10 min) and in-flight dedupe, like `useDiscovery`.
- Hidden collection ids live in `localStorage` (`photofrontend.smartCollections.hidden.v1`);
  `hide` and `restoreHidden` are the user controls.
- Errors leave the advisory section out instead of showing a broken block.

## UI — `src/components/SmartCollections.tsx`

- Added to `LightTablePoc` between the light table and Best shots, inside the existing cream
  section.
- Copy is explicit: suggestions from saved metadata and the similarity index, not albums.
- Cards show cover, kind, title, photo count, album and a short reason.
- Controls: kind filter (All / Similar / By date), open, hide, restore hidden.
- Opening a collection reveals its photos inline, links the albums it spans, suggests nearby
  related albums, and opens a photo in the existing `ImageModal` with next/previous inside the
  collection. The inline grid shows at most 60 photos and points to the albums for the rest.
- 390 px: one card per row, two photo columns; 1440 px: three cards, four photo columns.

## Tests

- `src/lib/smartCollections.test.ts` — vectors/cosine, time runs and gaps, theme threshold,
  similarity groups, dedupe/diversity/limit, related albums, stable ids.
- `src/hooks/useSmartCollections.test.ts` — success path, partial failures, seed cap, cache,
  hidden/restore behaviour, disabled state.
- `src/components/SmartCollections.test.tsx` — loading, cards, filter, open panel, hide/restore,
  modal open/advance.
- `src/hooks/useImageGallery` type change is additive (`rating?`).

## Acceptance mapping

| Criterion | Evidence |
|---|---|
| Grouped by similarity and time | lib tests for time runs + similarity groups; live `/similar` seed requests |
| Smart collections surfaced | home section, cards, inline viewer |
| Persisted metadata, no repeated AI | only `/api/albums/published`, `/api/albums/{id}/photos`, `/api/photos/{id}/similar`; no `/search` |
| Advisory and user-controllable | "suggestions, not albums" copy, filter, hide, restore |
