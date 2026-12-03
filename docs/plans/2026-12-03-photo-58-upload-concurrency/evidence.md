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
| `npm run test:cov` | 0 | 45 files, 283 tests; **85.56 lines / 78.26 branches** |
| `npm run build` | 0 | built in 1.97 s; one existing chunk-size warning |

Baseline before the change: 45 files, 281 tests; 85.48 lines / 78.10 branches; lint
3 warnings. The branch adds two tests and removes one baseline lint warning (the
`UploadPage` effect no longer trips `react-hooks/set-state-in-effect` on its own); it
adds no warning.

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
| `main` (one at a time) | 2,337 ms | 2,319 ms | 2,323 ms | **2,323 ms** |
| This branch (window of 3) | 790 ms | 788 ms | 792 ms | **790 ms** |

**2.94× faster** for the same nine-file batch at the same per-request latency. The
theoretical floor with perfect overlap is 750 ms (three waves of three), and the branch is
within 5 % of it.

The stub fixes per-request latency to isolate the scheduler. The real-world gain will be
smaller when the client uplink is the bottleneck, and larger when Functions image
processing is the bottleneck; either way the server now sees up to three photos being
processed instead of one.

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
{"label":"main","files":9,"latencyMs":250,"timingsMs":[2337,2319,2323],"medianMs":2323,"idealMedianMs":750}
{"label":"branch","files":9,"latencyMs":250,"timingsMs":[790,788,792],"medianMs":790,"idealMedianMs":750}
```

## Concurrency and reliability tests

`npx vitest run src/pages/admin/UploadPage.test.tsx` — 11 tests pass:

- five queued files start **exactly three** uploads; one completion refills exactly one
  slot; all five finish and reach the review navigation in queue order;
- one rejected upload leaves the other in-flight files running; the two successes still
  reach the review navigation;
- single-file progress, beforeunload warning, retry, malformed response, album creation,
  remove/clear and metadata enqueue keep their existing assertions.

## UI review

Pending the `ui-review` gate (Impeccable critique + audit at 390 px and 1440 px). Findings
and fixes are appended before merge.
