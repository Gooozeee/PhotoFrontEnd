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
| `test:cov` | 48 files, 315 tests passed; **86.83 % lines / 78.65 % branches** (thresholds 80/70) |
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

- A `/similar` neighbour with `albumId = null` is never surfaced. Album membership is the
  publication gate, so an unalbumed photo cannot reach the section.
- The advisory loader uses one bounded request per album/seed (no retry storm), falls back to the
  unpaged album route only for 5xx/network failures, and never retries a 429.
- Album and photo ids are percent-encoded in request paths.
- Hidden ids are capped at 100 × 200 characters; malformed localStorage values are ignored and
  covered by tests.

## Rendered review

- Desktop 1440: `/tmp/opencode/ui-review/smart-collections-1440.png`
- Desktop 1440, open collection: `/tmp/opencode/ui-review/smart-collections-1440-open.png`
- Mobile 390: `/tmp/opencode/ui-review/smart-collections-390.png`
- Mobile 390, open collection: `/tmp/opencode/ui-review/smart-collections-390-open.png`
- Console: no page errors or console errors in the capture run.

States walked: loading skeleton, populated cards, kind filter, expanded collection with albums and
related albums, photo lightbox with next/previous, hide and restore hidden, all-hidden message.
