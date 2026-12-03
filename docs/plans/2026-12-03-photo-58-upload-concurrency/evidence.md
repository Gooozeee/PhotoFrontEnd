# PHOTO-58 — evidence

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#58`
**Branch:** `feat/photo-58-upload-concurrency`
**Gate:** `npm run verify`

## Infrastructure correction

The ticket was written for a VPS. The live backend is Azure Functions (Windows
Consumption, .NET 10 isolated) with Supabase Postgres and Storage; the Oracle VM and its
self-hosted runner are decommissioned. There is no VPS capacity to tune and no
repository-owned background runner sharing that host. The remaining serialisation is the
admin browser queue, which this branch widens to three requests.

Backend facts checked read-only (PersonalBackEnd `main` `362c26c`):

| Claim | Evidence |
|---|---|
| Variants of one photo already upload concurrently | `src/Core/Core.Application/Photos/Services/ImageUploadService.cs` — `Task.WhenAll(uploadTasks)` |
| Metadata work is off the upload path | `PhotoService.UploadAsync` → `TryEnqueueMetadataAsync` only inserts a `PhotoMetadataJob`; `MetadataDrainer.ProcessJobAsync` does Gemini/embeddings |
| Background worker is bounded | `MetadataProcessingFunction` hourly timer; `METADATA_THROTTLE_MS` 4 s and `METADATA_RUN_TIMEOUT_MINUTES` 5 in `deploy-functions.yml` |
| No VPS runner in the default path | `deploy-functions.yml` uses `vars.CI_RUNNER == 'self-hosted' && 'self-hosted' || 'ubuntu-latest'`; `deploy-production.yml` records the Oracle VM retirement |

## Commands

| Command | Exit | Result |
|---|---|---|
| `npm run format:check` | 0 | all files formatted (two touched files written with Prettier) |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | 0 errors / 2 warnings (ceiling 3) |
| `npm run test:cov` | 0 | 45 files, 287 tests; **85.89 lines / 78.41 branches** |
| `npm run build` | 0 | built in 2.12 s; one existing chunk-size warning |

Baseline before the change: 45 files, 281 tests; 85.48 lines / 78.10 branches; lint
3 warnings. The branch adds six tests and removes one baseline lint warning (the
`UploadPage` effect no longer trips `react-hooks/set-state-in-effect` on its own); it
adds no warning.

Negative proof: with `MAX_CONCURRENT_UPLOADS` temporarily set to `1`, the concurrency test
fails (`expected "spy" to be called 3 times, but got 1 times`, exit 1). Restored to 3, the
same test passes. The ordering assertion also fails if `orderUploadedPhotoIds` is removed,
because the completion order in that test is deliberately scrambled.

The 2 remaining warnings are the TD-40 baselined ones: `useImageGallery.ts` and
`UploadPage.tsx`'s effect dependency list. No new suppression, no threshold change.

## Measured throughput, before and after

Method: production build of `main` and of this branch, each served as static files by a
local Node server. Chromium (Playwright 1.65.2, `chromium-1255`) with all
`http://api.test/api/**` calls fulfilled by a stub. `POST /api/photos/upload` waits 250 ms
before answering; nine 1×1 JPEG files are queued in one batch; the stopwatch runs from
`setInputFiles` to the `/admin/photos?review=` navigation. Three runs per build, fresh
page each run.

| Build | Run 1 | Run 2 | Run 3 | Median |
|---|---|---|---|---|
| `main` (one at a time) | 2,311 ms | 2,306 ms | 2,312 ms | **2,311 ms** |
| This branch (window of 3) | 793 ms | 784 ms | 792 ms | **792 ms** |

**2.92× faster** for the same nine-file batch at the same per-request latency. The
theoretical floor with perfect overlap is 750 ms (three waves of three), and the branch is
within 6 % of it.

The stub fixes per-request latency to isolate the scheduler. The real-world gain will be
smaller when the client uplink is the bottleneck, and larger when Functions image
processing is the bottleneck; either way the server now sees up to three photos being
processed instead of one. The harness is local to the session and not committed, so the
number is indicative of the queue change rather than a reproducible CI benchmark.

Reproduce (paths are local to the session, not committed):

```bash
# build each side with dummy build-time env, copy dist to /tmp/opencode/bench-{main,branch}
VITE_SUPABASE_URL=http://127.0.0.1:9999 VITE_SUPABASE_ANON_KEY=dummy \
VITE_API_BASE_URL=http://api.test npm run build

node /tmp/opencode/upload-bench/server.mjs /tmp/opencode/bench-main 4173 &
node /tmp/opencode/upload-bench/server.mjs /tmp/opencode/bench-branch 4174 &
node /tmp/opencode/upload-bench/bench.mjs main http://127.0.0.1:4173
node /tmp/opencode/upload-bench/bench.mjs branch http://127.0.0.1:4174
```

Raw output:

```text
{"label":"main","files":9,"latencyMs":250,"timingsMs":[2311,2306,2312],"medianMs":2311,"idealMedianMs":750}
{"label":"branch","files":9,"latencyMs":250,"timingsMs":[793,784,792],"medianMs":792,"idealMedianMs":750}
```

## Concurrency and reliability tests

`npx vitest run src/pages/admin/UploadPage.test.tsx` — 13 tests pass:

- five queued files start **exactly three** uploads; one completion refills exactly one
  slot; completions are resolved out of order and the review link still follows queue
  order;
- one rejected upload leaves the other in-flight files running, stays on the upload page
  with Retry enabled, and the retry joins the earlier successes in queue order;
- an uploading card cannot be removed; two in-flight files keep independent progress
  percentages; single-file progress, beforeunload, retry, malformed response, album
  creation and metadata enqueue keep their existing assertions.

`PhotosPage` and `LibraryPage` now open the first id in `?review=` rather than the first
photo in server order; their tests assert the editor's `File name` value. `api.test.ts`
pins the 120 s upload timeout and the one-shot sign-out.

## Reviews and fixes

**Code review** (CHANGES REQUESTED → resolved): ordering proof made non-vacuous by
resolving completions out of order; review-order consumer fixed in `PhotosPage` and
`LibraryPage`; "left in flight" wording corrected; per-file progress independence and
remove-while-uploading tests added; orphaned in-flight items are dropped instead of
leaving a permanent `uploading` row; unknown ids sort last.

**Security review** (PASS WITH FOLLOW-UPS → resolved): concurrent 401/403s now sign out
once (`signOutOnce`); `XMLHttpRequest.timeout = 120_000` releases a stalled slot instead of
holding it forever. Open P3s (batch-size cap, 429 `Retry-After` handling) are pre-existing
and recorded here as follow-ups, not blockers.

**UI review** (BLOCKED → fixes applied):

| Finding | Severity | Fix |
|---|---|---|
| Long filename widened the queue card to 670 px and clipped the batch panel at 390 px | P0 | `min-w-0` on the card root; measured `scrollWidth === innerWidth` (390) |
| Banner `sticky` scrolled away (`overflow-x: hidden` created the scroll container) | P1 | `overflow-x: clip` on html/body; `top-24`; measured banner top **96 px** after scrolling at 390 and 1440 |
| `role=status` re-announced the whole banner on every progress tick | P1 | milestone-only `sr-only` live region; `aria-valuetext` on the batch bar |
| Averaged in-flight percentage moved backwards and was labelled `% sent` | P1 | with N>1 show "N photos uploading" and no single-file percentage; per-file bars stay on the cards |
| 12 px queue stat labels at 3.82:1 contrast | P1 | `text-white/60` (≈7:1); same for the AdminShell kicker |
| "left in flight", "in-flight progress", mixed copy | P2 | "left in the queue", "Uploading (N)", "up to 3 at a time" throughout |
| Partial failure navigated away and destroyed Retry | P2 | navigate only when `failed === 0`; otherwise stay with Retry enabled |
| Refresh disabled with no visual state; blank loading state | P2 | disabled opacity; "Loading albums and photos…" |

Re-audit is the final gate before merge.

