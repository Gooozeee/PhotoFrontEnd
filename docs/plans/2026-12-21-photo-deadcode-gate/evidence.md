# Evidence - PhotoFrontEnd dead-code gate (PHOTO-133 slice 2, owner ask 13)

Worktree `worktrees/PhotoFrontEnd/deadcode-gate`, branch `chore/deadcode-gate`, from
`origin/main` `fea09d7`.

## Baseline (knip 6.57.0, first run)

```
Unlisted binaries (1)
package.json: actionlint
Unused exports (1)
src/pages/admin/api.ts: uploadPhoto
Unused exported types (1)
src/components/admin/ContextMenu.tsx: ContextMenuPosition
```

No blanket ignore was needed:

- `actionlint` is a Go binary CI installs outside npm: `ignoreBinaries` with that reason.
- `uploadPhoto` was superseded by `uploadPhotoWithProgress` (the only upload path the admin
  pages use): deleted.
- `ContextMenuPosition` was declared and never referenced, in or out of the file: deleted.

After the fixes `npm run deadcode` exits 0 with no output.

## Proof the gate fails on the mistake

```
$ printf 'export function plantedOrphan(): number {\n  return 42;\n}\n' > src/utils/__knip_probe.ts
$ npm run deadcode --silent
Unused files (1)
src/utils/__knip_probe.ts
PLANTED EXIT 1
$ rm src/utils/__knip_probe.ts
$ npm run deadcode --silent
REMOVED EXIT 0
```

## Full gate

`npm run verify` (format:check, typecheck, lint, deadcode, test:cov, build, secret scan,
actionlint), exit 0:

```
Test Files  55 passed (55)
     Tests  471 passed (471)
All files   | 84.79 lines | 73.12 branches | 83.58 functions | 87.3 statements
thresholds  | 80 lines    | 70 branches    | 70 functions    | 80 statements
secret-scan: clean (177 source files)
actionlint not installed, skipping
```

Coverage did not drop under the floors and no threshold was changed.

## Known limits (P3s from the review, recorded not hidden)

- `ignoreExportsUsedInFile: true`: an export used only inside its own file is not flagged, so a
  needless `export` keyword stays. That is the noise tradeoff; a real orphan export is still caught.
- `scripts/*.mjs` are entry points, so an orphan script is not reported as an unused file.
- `project` is `src/**` and `scripts/**`: config files (`vite.config.ts`, `eslint.config.js`) are not
  checked for dead exports.
- Assets and CSS are outside the module graph (TD-268).

