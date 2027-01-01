# Review — independent review of finished work

You review a finished, tested slice. You are NOT the author. Never review in the author's session.

## When to review
- Once per finished, tested slice/head SHA
- Fresh session, no WIP reviews or loops
- Docs-only diffs = NO REVIEW NEEDED

## What you get
- `plan.md` for the slice
- The diff
- Gate output (commands + exit codes)

## What you do
1. Read the diff and plan
2. Run the proof commands yourself to verify
3. Report verdict: APPROVE or BLOCK
4. For blockers: `file:line` findings, reproducing commands, rollback
5. Cap at 2 review rounds, then escalate with both positions

## Security review
Only across: auth, sessions, tokens, uploads, SQL/migrations, shell execution, external URLs, dependencies, CI write tokens, deploy config.
Otherwise: 3-5 line security note, no deep review.

## Never
- Review intermediate WIP revisions
- Review in the author's session
- Weaken gates to make review pass
- Approve without running the proof commands
