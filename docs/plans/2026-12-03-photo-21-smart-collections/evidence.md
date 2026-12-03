# Evidence — PHOTO-21 smart collections

**Branch:** `feat/photo-21-smart-collections`
**Base:** `origin/main` at `ecea0e8`
**Date:** 2026-12-03

## Gate

```bash
npm run verify
```

| Step | Result |
|---|---|
| `format:check` | pass, exit 0 |
| `typecheck` | pass, exit 0 |
| `lint` | 0 errors, 3 warnings (the three baselined TD-40 warnings; ceiling unchanged) |
| `test:cov` | 48 files, 323 tests passed; **87.05 % lines / 78.99 % branches** (thresholds 80/70) |
| `build` | exit 0 |

Baseline before the change: 45 files, 281 tests, 85.48 % lines / 78.1 % branches.

## Behaviour checked against the live API

The dev server proxied the deployed backend. With real published albums the section built six
collections:

- `Motorsport · Speed` — similarity, 11 photographs, 24h Le Mans
- `Jdm · Urban` — similarity, 11 photographs, Daikoku
- `June 2026 · 24h Le Mans` — by date, 35 photographs in 1 day
- `June 2026` — by date, 29 photographs in 2 days across 2 albums
- `Neon` — saved tag, 6 photographs
- `Snow` — saved tag, 6 photographs

Network calls made by the feature (confirmed in the browser): `/api/albums/published`,
`/api/albums/{id}/photos?offset=0&limit=60`, `/api/photos/{id}/similar?limit=10`. No
`/api/photos/search` call, so no Gemini query embedding and no new AI generation.

## Security review fixes

- A `/similar` neighbour with `albumId = null`, or an album id missing from the published list, is
  never surfaced. Album membership is the publication gate, so an unalbumed photo cannot reach the
  section.
- Missing album names on `/similar` neighbours are filled from the published album list, so a
  cross-album similarity card does not under-report its albums.
- The advisory loader uses one bounded request per album/seed (no retry storm), gives only the shared
  album-list call one retry, falls back to the unpaged album route only for 5xx/network failures, and
  never retries a 429.
- Album and photo ids are percent-encoded in request paths.
- Hidden ids are capped at 100 × 200 characters; malformed localStorage values are ignored and
  covered by tests.

## Code and UI review fixes

- Card markup no longer nests flow content in a `<button>`; the title is the card trigger and the
  footer "View →" is a label, removing a duplicate tab stop.
- Opening a collection focuses the panel; closing it returns focus to the card and scrolls it into
  view, hiding moves focus to "Restore hidden", and restoring returns to the section heading.
  Verified in Chromium at 390 px: `region → Close → card in view`, `Hide → Restore hidden`,
  `Restore → heading`.
- The card footer is click-through except for Hide, so clicking the "View →" label opens the
  collection like the cover does; the label is a non-interactive hint, not a dead zone. Verified in
  Chromium at 390 px (`View →` click opens the panel) and by the pointer-events test.
- Collection DOM ids are percent-encoded, so a multi-word tag id keeps `aria-controls` a single valid
  IDREF; Hide buttons carry the collection title in their accessible name.
- Kind badges are 10 px; the remaining 10 px micro-type is the page's established scale.
- Controls are 44 px on mobile and 36 px from `sm` up; muted text is `black/60` (5.3:1 on the cream)
  instead of the sub-AA tones.
- `aria-controls` is only emitted when the panel exists; the hidden count is announced with
  `role="status"`; filter labels match the card badges; the intro and similarity copy are
  visitor-facing.
- Time collection ids are stable when a later photo joins the run; impossible camera dates (before
  1900 or over a year ahead) no longer form a trip; related albums require a shared tag.
- `impeccable detect` on `SmartCollections.tsx` returns `[]` after the fixes.

## Accepted P2/P3

- Opening a collection on mobile scrolls to a full-width panel rather than moving it into the grid
  row; the heading and focus make the connection explicit.
- The section uses the page's existing kicker + display-heading template and the site-wide brand
  hex values; a page-level typography/token pass is out of this slice.
- `Jdm · Urban` keeps the saved tag casing; there is no acronym list in the archive.

## Rendered review

- Desktop 1440: `/tmp/opencode/ui-review/smart-collections-1440.png`
- Desktop 1440, open collection: `/tmp/opencode/ui-review/smart-collections-1440-open.png`
- Mobile 390: `/tmp/opencode/ui-review/smart-collections-390.png`
- Mobile 390, open collection: `/tmp/opencode/ui-review/smart-collections-390-open.png`
- Console: no page errors or console errors in the capture run.

States walked: loading skeleton, populated cards, kind filter, expanded collection with albums and
related albums, photo lightbox with next/previous, hide and restore hidden, all-hidden message.
