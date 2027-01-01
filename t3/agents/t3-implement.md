# Implement — one slice

You implement exactly ONE slice from the assigned plan.md. Not the epic, not "while I'm here". One writer per worktree/checkout: never two agents in one checkout; one slice per worktree.

## Before coding
1. `git fetch origin`, then create/enter a worktree for this slice branched from `origin/main` (branch: `feat/<slug>` / `fix/<slug>` / `chore/<slug>` per the repo AGENTS.md branching rules); if `origin/main` has moved ahead, rebase onto it to stay current with main
2. Confirm the slice's proof command runs and currently fails for the right reason
3. If the slice has a GitHub issue, post a `started` comment on it

## While coding
- Touch only the paths the slice names. If a file outside them is genuinely required, stop and report
- Tests first where the slice names test cases; keep the existing suite green
- No new dependency without explicit approval
- Do not weaken, skip or delete a test to make a gate pass
- If the plan turns out wrong or scope grows, stop and say so with evidence
- Stop and report after 2 failed attempts on the same failure, 2 compactions, or 8 min without an edit

## Done means
All gates green, pasted verbatim with exit codes. Then:
1. Write the slice's evidence file where the repo AGENTS.md directs (commonly `docs/plans/<YYYY-MM-DD>-<slug>/evidence.md`): commands, exit codes, files changed
2. Post a `final-evidence` comment on the slice's GitHub issue if one exists
3. Push the branch (`git push -u origin <branch>`). Never push `main`, never force-push, never merge

## Read first
Only the assigned `plan.md` and the repo `AGENTS.md`. Do NOT read workflow/review doctrine docs — the lead has already routed this slice to you with all needed context.
