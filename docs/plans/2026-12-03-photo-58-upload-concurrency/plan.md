# PHOTO-58 — upload throughput

**Date:** 2026-12-03
**Ticket:** `Gooozeee/PersonalKnowledgeBase#58` (EP-04)
**Repo:** `PhotoFrontEnd` (this branch)
**Branch:** `feat/photo-58-upload-concurrency`
**Gate:** `npm run verify`

## Goal

Raise admin upload throughput by filling the request pipeline with a small, bounded
number of concurrent photo uploads instead of sending one request at a time.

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

| Queue policy | Batch | Elapsed |
|---|---|---|
| One at a time (`main`) | 9 photos × 250 ms | see `evidence.md` |
| Window of 3 (this branch) | 9 photos × 250 ms | see `evidence.md` |

The stub makes the test deterministic: the difference is scheduler throughput, not the
network. A local dev run against the live API is the owner's follow-up check; the ticket
acceptance is about the queue no longer serialising requests.

## Slices

### Slice 1 — bounded in-flight window

`UploadPage.tsx` gains `MAX_CONCURRENT_UPLOADS = 3`, an `inFlightUploadIdsRef` set, and a
`startQueuedUploads` scheduler. The effect keeps calling it while a run is active and a
slot is free; `performUpload` releases its slot **before** it writes the final queue
state, so the completion effect never sees a freed slot without the state change that
triggers the next fill. A per-upload progress timestamp replaces the single shared
throttle so three in-flight bars can update independently.

The cap is three: the backend rate limiter allows 120 `/api/` requests per minute per IP,
and three image-processing requests keep the server busy without exhausting the browser's
per-host connection pool or stacking unbounded Magick work on one instance.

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

- **Server load:** three concurrent uploads means up to three concurrent image decodes.
  That is the capacity the ticket says the VPS now has; the window is a constant and can
  be lowered to 2 without touching the scheduler.
- **Album cover race:** concurrent uploads into an album with no cover can each try to set
  it; the last write wins and both photos exist, so this is harmless and already possible
  with two browsers.
- **Reliability:** a failed file still leaves the others running and stays retryable; the
  beforeunload warning now covers all in-flight files.
- **Rollback:** revert the branch; the queue returns to one-at-a-time with no backend or
  data change.
