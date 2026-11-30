## What and why
One paragraph. Link the card (`$KB/Platform/Projects/…`) if behaviour changes.

## Linked plan
`docs/plans/<YYYY-MM-DD>-<slug>/plan.md`

## Proof — paste commands and exit codes
```
npm run verify
```
Negative proof (the gate fails when the thing is broken):

## Rollback
One line or one command.

## UI review — only when a rendered surface changed
- verdict: pass / blocked / not applicable
- 390 px and 1440 px looked at, plus the states this PR touches

## Risk and blast radius
Migrations, public contract, deploy, data.
