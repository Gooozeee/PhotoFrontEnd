# PHOTO-58 — upload throughput

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#58` (EP-04)
**Repo:** `PhotoFrontEnd` (this branch)
**Branch:** `feat/photo-58-upload-concurrency`
**Gate:** `npm run verify`

## Goal

Raise admin upload throughput by filling the request pipeline with a small, bounded
number of concurrent photo uploads instead of sending one request at a time.

## Infrastructure correction

The ticket's premise ("the VPS has enough CPU and memory", "the GitHub runner … do not
contend") is out of date. The live photo backend is **Azure Functions on a Windows
Consumption plan** (`.NET 10` isolated) with **Supabase** for Postgres and Storage; the
Oracle VM and its `OVH-VPS-RUNNER` runner are decommissioned (`docs/deployment.md` is
stale, `.github/workflows/deploy-production.yml` records the retirement). There is no VPS
to size and no self-hosted runner in the default path (`vars.CI_RUNNER` falls back to
`ubuntu-latest`), so the "runner contention" item has no code to change.

What remains true and testable:

- Functions Consumption scales out per instance; three concurrent uploads are bounded
  work, not unbounded fan-out.
- Supabase is the shared dependency: each photo already writes its variants concurrently,
  so the window multiplies that from 3 to at most 9 concurrent storage writes.
- The only background worker is `MetadataDrainer` (hourly timer, 4 s throttle, 5 minute
  budget). It is not on the request path.

## Why this is the frontend queue

The backend already does its own parallelism and keeps heavy work off the request path,
so the only one-at-a-time step left is the admin queue:

- `ImageUploadService.UploadAsync` stores the variants of **one** photo concurrently
  (`Task.WhenAll`), so a single upload already uses more than one storage request.
- `PhotoService.UploadAsync` writes the photo row and then calls
  `TryEnqueueMetadataAsync`, which only inserts a queued job. The Gemini/embedding work
  runs in `MetadataDrainer`, behind the hourly timer, throttled by `METADATA_THROTTLE_MS`
  (4 s default). It is not on the upload request path.
- `UploadPage.tsx` deliberately sends one browser request at a time and tells the user so:
  "run one at a time", "sequential processing", "Files are processed one at a time to
  keep memory usage predictable on the app service". That copy is the limit this ticket
  removes.

Concurrency in the browser is what makes the backend's image processing overlap: with
one request in flight the server has one decode/encode pipeline busy at a time.

## Measured baseline (before any change, 2026-12-03)

Every run: production build of the branch base (`main`), local static server, Chromium
through Playwright, all `/api/**` requests fulfilled by a route stub so the measurement
does not touch production. `POST /api/photos/upload` answers after a fixed 250 ms; nine
1×1 JPEG files are queued in one batch. The stopwatch starts when the files are set and
stops at the review navigation.

| Queue policy | Batch | Median elapsed |
|---|---|---|
| One at a time (`main`) | 9 photos × 250 ms | 2,317 ms |
| Window of 3 (this branch) | 9 photos × 250 ms | 794 ms |

That is **2.92×** for the scheduler; the ideal with perfect overlap is 750 ms (three
waves of three), so the branch is within 6 % of the model. The stub makes the test
deterministic: the difference is scheduler throughput, not the network. The harness lives
in `/tmp/opencode/upload-bench` and is not a product dependency, so treat the number as
indicative of the queue change; a local dev run against the live Functions app is the
owner's follow-up check.

## Slices

### Slice 1 — bounded in-flight window

`UploadPage.tsx` gains `MAX_CONCURRENT_UPLOADS = 3`, an `inFlightUploadIdsRef` set, and a
`startQueuedUploads` scheduler. The effect keeps calling it while a run is active and a
slot is free; `performUpload` releases its slot **before** it writes the final queue
state, so the completion effect never sees a freed slot without the state change that
triggers the next fill. A per-upload progress timestamp replaces the single shared
throttle so three in-flight bars can update independently.

The cap is three because that is the largest window that still respects the live
constraints: the Functions rate limiter allows 120 `/api/` requests per minute per IP, a
single Consumption instance has one vCPU for image decoding, and one photo already fans
out to three Supabase Storage writes. Three keeps the request pipeline full without
turning a large batch into a thundering herd on Functions or Supabase, and without
exhausting the browser's per-host connection pool.

### Slice 2 — progress, failure handling and copy

The banner keeps the batch bar monotonic and, when more than one file is uploading, shows
"N photos uploading" without a single per-file percentage (an average would move
backwards as files finish and new ones start). The per-file bars stay on the queue cards.
The sticky banner is fixed at `top-24` and `html/body` use `overflow-x: clip`, so it
actually sticks below the fixed nav. The live region announces only completed/failed
milestones, not every progress tick.

A run with any failure stays on the upload page instead of navigating away, so the failed
files keep their Retry button. Copy that promised sequential uploads states "up to 3 at a
time", the queue card gets `min-w-0` so a long filename cannot clip the batch panel at
390 px, and the secondary labels move from `text-white/40`–`/45` to `text-white/60`
(3.82–4.43:1 → ≈7:1). The batch percent includes partial in-flight progress, so it moves
during the first wave and never regresses.

### Slice 3 — tests

- Existing queue test renamed to match the behaviour.
- New: a five-file batch starts exactly three uploads, refills one slot per completion, and
  resolves **out of order**; the review query is still sorted by queue position, so
  removing `orderUploadedPhotoIds` fails the test.
- New: one rejected upload does not stop the other in-flight files and stays on the page
  with Retry enabled; the retried file joins the earlier successes in queue order.
- New: an uploading card cannot be removed, and two in-flight files keep independent
  progress percentages (a shared throttle would drop the second update).
- `PhotosPage` and `LibraryPage` now select the **first id in the query string**, not the
  first photo in server order, and their tests assert the editor's `File name` value.
- The API test pins the size-scaled upload timeout (2 min floor) and the shared
  sign-out promise across concurrent 401s.

Proof: `npx vitest run src/pages/admin/UploadPage.test.tsx src/pages/admin/PhotosPage.test.tsx src/pages/admin/LibraryPage.test.tsx src/pages/admin/api.test.ts`.

### Slice 4 — evidence and handoff

`evidence.md` records the `npm run verify` exit codes, coverage, the before/after batch
measurement, and the lint warning count (must stay at or below the TD-40 ceiling of 3).

## Risks and rollback

- **Functions load:** three concurrent uploads means up to three concurrent image decodes
  and nine Supabase Storage writes. Consumption scale-out absorbs that; if the free tier
  or one instance proves tight, lower `MAX_CONCURRENT_UPLOADS` to 2 without touching the
  scheduler.
- **Background worker:** the hourly `MetadataDrainer` can overlap an upload run. It is
  throttled, time-boxed, runs on its own invocation, and only performs a thumbnail fetch
  plus JSON, not image decoding; no change is needed for this ticket.
- **Album cover race:** concurrent uploads into an album with no cover can each try to set
  it; the last write wins and both photos exist, so this is harmless and already possible
  with two browsers.
- **Reliability:** a failed file still leaves the others running and stays retryable; the
  beforeunload warning now covers all in-flight files.
- **Rollback:** revert the branch; the queue returns to one-at-a-time with no backend or
  data change.

## Follow-up slice (same ticket, second PR)

`main` already carries the `/admin/upload` window (PR #90). This follow-up closes the
remaining upload surface and the reliability gaps that PR listed as follow-ups, without
reopening the backend work:

- The **Library drag/drop** loop still awaited one `uploadPhotoWithProgress` at a time.
  Move it onto the same bounded window through one shared helper
  (`src/pages/admin/uploadConcurrency.ts`), so both surfaces use
  `MAX_CONCURRENT_UPLOADS = 3` and one definition cannot drift from the other.
- The Library banner becomes **aggregate**: it shows completed/total and one monotonic
  overall percentage built from settled files plus each in-flight file's capped progress,
  instead of a single current filename that concurrency would make meaningless.
- A batch **guard** refuses a drop or queue above 200 files or 2 GiB before any request
  starts. The tab holds every queued file in memory; the old flow accepted thousands.
- A **429** from the `/api/` limiter now carries its `Retry-After` wait. A wait up to 30 s
  is retried once inside the same upload slot; a longer one is surfaced as
  "Too many uploads at once. Try again in Ns." instead of the generic failure. When the
  browser cannot read the header (cross-origin without `Access-Control-Expose-Headers`),
  the client surfaces "Try again shortly." and does not guess a shorter wait.

No backend, schema or deployment change: variants already upload in parallel, metadata is
already enqueued behind the hourly throttled drainer, and CI stays on GitHub-hosted
`ubuntu-latest`.

Proof: `npm run verify`; the four focused admin test files named in the evidence.

