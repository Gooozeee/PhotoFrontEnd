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
| `npm run test:cov` | 0 | 48 files, 346 tests; **87.89 lines / 79.65 branches** |
| `npm run build` | 0 | built in 2.17 s; one existing chunk-size warning |

Rebase base `origin/main d8c2d82` (includes PHOTO-57 and PHOTO-21). The branch adds ten tests; the shared `verify` baseline after the rebase is 336 tests. Lint stays at 2 warnings under the ceiling of 3. The branch adds eleven tests and removes one baseline lint warning (the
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
| `main` (one at a time) | 2,313 ms | 2,313 ms | 2,307 ms | **2,313 ms** |
| This branch (window of 3) | 797 ms | 787 ms | 782 ms | **787 ms** |

**2.94× faster** for the same nine-file batch at the same per-request latency. The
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
{"label":"main","files":9,"latencyMs":250,"timingsMs":[2313,2313,2307],"medianMs":2313,"idealMedianMs":750}
{"label":"branch","files":9,"latencyMs":250,"timingsMs":[797,787,782],"medianMs":787,"idealMedianMs":750}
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
pins the shared sign-out promise (two concurrent 401s call `signOutAdmin` once) and the
size-scaled upload timeout (8 MB → 160 s).

## Reviews and fixes

**Code review** (CHANGES REQUESTED → resolved): ordering proof made non-vacuous by
resolving completions out of order; review-order consumer fixed in `PhotosPage` and
`LibraryPage`; "left in flight" wording corrected; per-file progress independence and
remove-while-uploading tests added; orphaned in-flight items are dropped instead of
leaving a permanent `uploading` row; unknown ids sort last.

**Security review** (PASS WITH FOLLOW-UPS → resolved): concurrent 401/403s share one
sign-out promise, so every caller waits for the teardown before redirecting;
`XMLHttpRequest.timeout` scales with file size (2 min floor, 50 KB/s assumption) so a
stalled request releases its slot without cutting off a large photo on a slow link. Open
P3s (batch-size cap, 429 `Retry-After` handling) are pre-existing and recorded here as
follow-ups, not blockers.

**UI review** (BLOCKED → fixes applied):

| Finding | Severity | Fix |
|---|---|---|
| Long filename widened the queue card to 670 px and clipped the batch panel at 390 px | P0 | `min-w-0` on the card root; measured `scrollWidth === innerWidth` (390) |
| Banner `sticky` scrolled away (`overflow-x: hidden` created the scroll container) | P1 | `overflow-x: clip` on html/body; `top-24`; measured banner top **96 px** after scrolling at 390 and 1440 |
| `role=status` re-announced the whole banner on every progress tick | P1 | milestone-only `sr-only` live region; `aria-valuetext` on the batch bar |
| Averaged in-flight percentage moved backwards and was labelled `% sent` | P1 | with N>1 show "N photos uploading" and no single-file percentage; per-file bars stay on the cards |
| 12 px queue stat labels at 3.82:1 contrast | P1 | `text-white/60`; re-audit measured **7.31:1**; the remaining 12 px `/45` labels and AdminShell stat labels were lifted to `/60` in the second pass |
| "left in flight", "in-flight progress", mixed copy | P2 | "left in the queue", "Uploading (N)", "up to 3 at a time" throughout |
| Partial failure navigated away and destroyed Retry | P2 | navigate only when `failed === 0`; otherwise stay with Retry enabled |
| Refresh disabled with no visual state; blank loading state | P2 | disabled opacity; "Loading albums and photos…" |
| Pinned banner static at 0 % during the first wave, then dropping at the last boundary | P2 | overall percent includes partial progress (`done + Σprogress`), capped at 99 until every file settles, so it is monotonic 0→100 |
| Final message not announced | P2 | message bar is `role=status` / `role=alert`; banner has a milestone-only live region |

The final re-audit ran on the production build at 390 px and 1440 px with empty, loading,
in-flight, failure, long-name and scrolled states. Browser path: seeded admin session →
`/admin/upload` → queue five files → first wave → scroll to the sticky banner → fail one
file → queue a 61-character filename at 390 and 320 px. Screenshots saved and opened:
`/tmp/opencode/photo58-inflight-390.png`, `photo58-inflight-1440.png`,
`photo58-failed-1440.png`, `photo58-longname-390.png`, `photo58-sticky-390.png`,
`photo58-sticky-1440.png`. After the rebase the same output was recaptured: sticky top
96 px, `scrollWidth === innerWidth` at 390, no contrast finding below 4.5:1.


## Follow-up slice — Library window, batch guard and 429

**Branch:** `feat/photo-58-library-upload-window` · **Base:** `origin/main 0471013` (PR #91).
PR #90 already carries the `/admin/upload` window; this slice closes the two upload surfaces
on one definition.

### Commands

| Command | Exit | Result |
|---|---|---|
| `npm run format:check` | 0 | all files formatted |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | 0 errors / 2 warnings (the TD-40 baseline, ceiling 3) |
| `npm run test:cov` | 0 | 50 files, 390 tests; **88.59 lines / 80.66 branches** |
| `npm run build` | 0 | built in 1.92 s; one existing chunk-size warning |

Baseline on the card was 88.40 / 80.34 at 372 tests; this branch raises both.

### Scheduler throughput, before and after

Method: real timers, the committed `runWithConcurrency` helper over nine items, each worker
waits 250 ms. Limit 1 reproduces the old Library `for` loop; limit 3 is this branch. Three
runs per policy, same process.

| Policy | Runs | Median |
|---|---|---|
| One at a time (limit 1, old Library loop) | 2,254 / 2,253 / 2,252 ms | **2,253 ms** |
| Window of 3 (this branch) | 751 / 751 / 750 ms | **751 ms** |

**3.00×** for the same nine-file batch, within 0.1 % of the 750 ms floor. This is the same
scheduler measurement method as the `/admin/upload` table above; it isolates the window, not
the network. `/admin/upload` and the Library now call the same helper, so the two surfaces
cannot drift.

### Tests added

- `uploadConcurrency.test.ts` — count cap, byte cap, accepted batch, window/refill/peak,
  zero window and empty batch (6 tests).
- `LibraryPage.test.tsx` — two files start together and the banner is aggregate and
  monotonic (55 % stays 55 % when a file re-reports 30 %); a single file keeps its own
  name/percent and does not move backwards; five files start three, refill to four and
  five, and the aggregate percent does not fall; a second drop during a batch is refused;
  five files with the first rejected still start all five, report one failure and enqueue
  metadata; a batch over the count cap is refused before any request.
- `UploadPage.test.tsx` — a batch over the count cap is refused before queueing; files
  already in the queue count toward the cap; a retried file that reports 30 % after 100 %
  leaves the batch bar at 99 %.
- `api.test.ts` — a 45 s `Retry-After` surfaces as `UploadError` with the wait; a 2 s wait is
  retried once; a second 429 is not retried again; an unreadable header surfaces
  "Try again shortly" without retrying; an HTTP-date further than the 30 s window is
  surfaced.

Negative proofs: with `MAX_CONCURRENT_UPLOADS` set to `1`, the Library window test fails
(`expected "spy" to be called 3 times, but got 1 times`, exit 1). Ignoring in-flight progress
in `getOverallPercent`, or dropping the per-file `Math.max`, fails the aggregate test (0 %
or 43 % instead of 55 %). Removing the per-file `catch` makes the five-file failure test
report four failures instead of one. All restored, the suite passes.

### Review fixes

- **Code review (CHANGES REQUESTED → resolved):** the two-file failure test was vacuous
  (both requests were already in flight, so removing the per-file `catch` kept it green);
  it is now a five-file batch where the failed slot must refill and exactly one failure is
  reported. The aggregate maths and the per-file monotonic clamp now have assertions that
  fail under the mutations above. The `/admin/upload` retry progress regression is fixed by
  `Math.max(entry.progress, percent)`, and its queue guard now counts files already queued.
- **Security review (PASS WITH FOLLOW-UPS → P2 fixed):** `Retry-After` is not a
  CORS-safelisted response header, so a cross-origin build cannot read it unless the backend
  exposes it. The client no longer invents a 2 s wait: with no readable header it surfaces
  "Too many uploads at once. Try again shortly." and does not retry. The token is read per
  attempt so a refresh during the wait is picked up, and a second batch cannot start while
  one is in flight. Backend exposure of `Retry-After` and a 25 MB per-file guard remain
  follow-ups (below).


### Behaviour added

- **Batch guard:** a drop or queue over 200 files or 2 GiB is refused up front with a clear
  message, so an accidental folder drop cannot exhaust the tab. `/admin/upload` counts files
  already in its queue, not just the new drop.
- **429:** `Retry-After` is parsed as seconds or an HTTP date. A visible window up to 30 s is
  waited out and retried once inside the same upload slot (the slot stays occupied, so the
  retry does not add pressure). A longer window is surfaced as "Too many uploads at once.
  Try again in Ns." A header the browser cannot read (cross-origin without
  `Access-Control-Expose-Headers`) surfaces "Try again shortly." and is not retried, rather
  than guessing a shorter wait and hitting the limiter again.
- **Library progress:** completed/total plus one monotonic overall percentage built from
  settled files and each in-flight file's capped progress. A single-file batch still shows
  its filename and per-file percentage. A second batch cannot start while one is running, so
  the banner and the beforeunload warning keep one owner.

No backend, schema or deployment change: variants already upload in parallel, metadata is
already enqueued behind the hourly throttled drainer, and CI remains GitHub-hosted.

### Follow-ups (not blocking)

- **PersonalBackEnd:** expose `Retry-After` (`Access-Control-Expose-Headers`) in
  `CorsMiddleware` so the browser can read the real wait cross-origin. Until then the
  frontend surfaces "Try again shortly." without retrying.
- **Frontend:** a per-file 25 MB guard matching `MultipartFormParser.MaxBodySize`; the server
  already rejects larger files with 413, but the client still spends time uploading them.
- **Upload idempotency:** a timeout or abort after the server committed can leave an orphan
  photo on a manual retry (pre-existing; the 429 auto-retry is pre-write and safe).
