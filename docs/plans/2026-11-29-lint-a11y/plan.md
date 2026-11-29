# Lint debt, slice 3 — accessibility findings

**Date:** 2026-11-29
**Branch:** `chore/lint-a11y`

## Goal

Clear the last 6 `jsx-a11y` warnings and take the ceiling from 9 to 3.

## Changes

| File | Finding | Fix |
|---|---|---|
| `NavBar.tsx` | `no-autofocus` ×2 | `autoFocus` removed; an effect focuses the field when the search opens, so focus is still where the user expects but the page no longer steals it on load |
| `ImageModal.tsx` | `click-events-have-key-events`, `no-noninteractive-element-interactions` | the image is wrapped in a real `<button>` with `aria-pressed` and a dynamic label (`Zoom into/out of the photo`), so Enter/Space zoom natively |
| `FolderTree.tsx` | same pair | the chevron was a `span role="button"` nested inside the row button (invalid and keyboard-dead); expand/collapse is now a sibling `<button>` with `aria-expanded` on the row button |
| `LightTablePoc.tsx` | `no-autofocus` | `autoFocus` removed; the Close button takes focus from an effect on mount |

No visual redesign: same colours, spacing and labels; the folder chevron gained a 24 px focus target and the row keeps its accessible name `Open folder <name>`.

## Proof

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | 0 errors / 3 warnings (was 9) — only TD-40 remains |
| `npx vitest run` | 0 | 47 files, 263 tests (one new) |
| `npm run test:cov` | 0 | 86.41 / 77.89 / 71.3 |
| `npm run verify` | 0 | all four |

## UI review (Impeccable gate)

Rendered and inspected at 390 and 1440 px plus a live keyboard check; the app ran
against `vite` on `127.0.0.1:5199` with stub API env so the shells render.

| Surface | 390 | 1440 | Interaction |
|---|---|---|---|
| Public header + search | capture | capture | `Open search` → focus lands on `Global search results` input (verified via `document.activeElement`) |
| Photo viewer / zoom | capture | capture (in-app 1000 px; headless Firefox dropped the `dialog` at 1440, DOM verified open) | `Enter` on the zoom button flips `aria-pressed` true and the label to `Zoom out of the photo` |
| Admin folder tree | capture | capture | expand is a real button (`aria-label="Expand Travel"`), row exposes `aria-expanded` |
| Light table close | static | static | focus moves to Close on mount; Escape still closes (existing handler) |

Findings: none P0/P1. One P3 observed and accepted: the folder chevron adds a second
tab stop per branch; the alternative (one tab stop with arrow-key tree navigation) is a
tree-widget change, not a lint fix, and is noted in TD-40's neighbourhood.

Screenshots live in `~/ffshots/` on the mini PC (`tree-390.png`, `tree-1440.png`,
`modal-390.png`, `home-390.png`, `home-1440.png`); they are evidence, not repository
artifacts.

## What is left (3)

`useImageGallery.ts:206` and `UploadPage.tsx:164/170` — TD-40, each needs a request/queue
redesign with its own tests. The ceiling of 3 holds them.

## Rollback

Revert the commit; keyboard and focus behaviour returns to the previous `autoFocus` /
nested-button version, and no visual style changes either way.
