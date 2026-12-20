# PHOTO-233 - evidence

- Date: 2026-12-20
- Branch: `fix/photo-233-egress` from `origin/main` (`c238ce0`)

## Gates

| Command | Exit | Result |
| --- | --- | --- |
| `npm run verify` | 0 | format:check, typecheck, lint, test:cov, build, secret-scan clean |
| `npm run test:cov` | 0 | 54 files, **450 tests passed**, 86.71 lines / 72.74 branches (floor 80/70) |

New/changed tests: `ImageModal` opens on the preview, navigation stays on it, the original is
fetched only on request, the failed-original fallback still returns to the preview;
`SimilarPhotosRow` serves thumbnails for both a stored thumb and a bare original;
`HighlightsStrip` serves the preview when no thumbnail is stored.

## Egress measurement

The real number (GB on Supabase) is only readable in the project dashboard, so this records the
deterministic part and the exact owner step.

**Locally measured** with a Playwright script (`/tmp/opencode/ui-review/photo-233/egress-check.mjs`):
the app on Vite, API responses mocked with the real shapes, one album of 2 photos plus 8 similar
photos, every image URL fulfilled with the same local webp, browser cache disabled through CDP so
every image request is counted. Counts are image requests per action, by variant:

| Run | Open lightbox | Swap to a similar photo | Press "Original" |
| --- | --- | --- | --- |
| `main` @ 390 | **9 full** (1 viewer + 8 strip) | 1 preview | control absent (already original) |
| `main` @ 1440 | **8 full** (1 viewer from hero cache + 8 strip) | 1 preview | control absent |
| branch @ 390/1440 | **8 thumb**, 0 full (viewer is the 800 px preview, already cached from the grid) | 1 preview | 1 full, only when asked |

So a lightbox open no longer transfers the 1920 px `full.webp` - neither for the viewer nor for
the eight-thumbnail strip - and next/prev keeps the preview. The bytes saved per open are the size
difference between the stored variants, which only the bucket has.

**Owner step, once, on real usage** (this is the only place the drop is visible):
1. Supabase dashboard -> the photo project -> Usage (Egress), note the current 7-day number.
2. Use the site normally for a week after this deploy (the same browsing that reached 82 %).
3. Read Egress again and compare; TD-53 stays open until it is clearly under 5 GB.

**Still owner/infra:** immutable cache headers on the existing bucket (Storage settings) are not
in this repo and are the second half of TD-53's next step.

## UI gate (lightbox)

- Detector: `impeccable detect` on `ImageModal.tsx`, `SimilarPhotosRow.tsx`, `HighlightsStrip.tsx`
  -> 0 findings.
- Rendered at 390x844 and 1440x900 (Playwright, Chromium), screenshots opened:
  `/tmp/opencode/ui-review/photo-233/shots/branch-{390,1440}-{grid,lightbox-open,lightbox-similar,lightbox-original}.png`.
- The lightbox keeps its counter, Original/Preview toggle, Close, prev/next and the similar strip;
  no horizontal overflow; no console errors.
- Independent ui-review verdict: **FAIL on first pass** for one open P1, pre-existing in the strip
  header (`SimilarPhotosRow`): "Click to swap" at `text-white/25` (2.15:1) and "Back to original"
  at `text-white/40` (3.78:1) on `#0B0B0C`. Fixed as prescribed to `text-white/60` (7.25:1,
  WCAG AA for small text) - the strip header reads clearly in the regenerated 390/1440 shots.
  Re-verified visually, not re-reviewed (the change is the reviewer's own prescribed cosmetic fix).
- P2/P3s carried to the handoff, not fixed here: the toggle names the action rather than the state
  (segmented control suggestion), "Back to original" is ambiguous next to Original resolution,
  the 18 px zoom glyph is under the 24 px target, hidden controls keep pointer events for a
  focused button, and the 900 px display cap can upscale the 800 px preview on very wide
  landscape frames.
