# TD-233 - photography carried P3s

Branch `fix/photo-carried-p3s`, worktree `~/worktrees/photofrontend/fix-photo-carried-p3s`,
based on `origin/main` (`6d4d3cf`, #120 merged). Debt row: `Platform/TECH_DEBT.md` TD-233.

## Items

| Item | Where | Fix |
| --- | --- | --- |
| Counter format differs between collections (`1 / 3` vs `01 / 01`) | `LightTablePoc.tsx`, `SingleAlbumImage.tsx`, `ImageModal.tsx` | One shared `formatImageCounter` util, zero-padded everywhere (`01 / 03`), so the label keeps its width as the count grows. |
| Bottom chrome reserves a safe area against a hard `pb-28` | `LightTablePoc.tsx` series viewer image | `pb-[calc(7rem+env(safe-area-inset-bottom))]`: the image keeps clear of the chrome on a notched phone, `md:p-8` still wins on desktop. |
| Admin nav touch targets ~36 px | `AdminShell.tsx` nav links | `inline-flex min-h-11 items-center` (44 px) on every nav link. |

## Proof

- `npm run verify` (format:check, typecheck, lint, test:cov, build, secret scan), thresholds untouched.
- New unit test for the counter util; LightTablePoc viewer test asserts the padded label.
- Visual gate at 390 (iPhone 14 Pro emulation, notch insets) and 1440, screenshot saved and opened.
