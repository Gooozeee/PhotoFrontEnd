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
| One at a time (`main`) | 9 photos × 250 ms | 2,323 ms |
| Window of 3 (this branch) | 9 photos × 250 ms | 790 ms |

That is **2.94×** for the scheduler; the ideal with perfect overlap is 750 ms (three
waves of three), so the branch is within 5 % of the model. The stub makes the test
deterministic: the difference is scheduler throughput, not the network. A local dev run
against the live Functions app is the owner's follow-up check; the acceptance is that the
queue no longer serialises requests.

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

### Slice 2 — progress and copy

The banner shows the average progress of the in-flight files and "N photos in flight"
when more than one is active. The batch panel keeps per-file bars. Copy that promised
sequential uploads now states the window ("up to 3 at a time"), and the queue files are
still a single album batch.

### Slice 3 — tests

- Existing queue test renamed to match the behaviour.
- New: a five-file batch starts exactly three uploads, then refills one slot per completion
  and finishes in queue order (the review query is sorted by queue position, not by which
  response arrived first).
- New: one rejected upload does not stop the other in-flight files; the successful ids
  still reach the review navigation.
- Existing single-file progress, retry, malformed-response, removal and clear tests stay.

Proof: `npx vitest run src/pages/admin/UploadPage.test.tsx`.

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
