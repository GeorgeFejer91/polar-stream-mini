# Agent workflow, context maintenance, and Git policy

## Working loop

1. Read `AGENTS.md`, then the router, durable project goal, and active checklist.
   Resume GSD state when present; keep one task-state owner.
2. Inspect Git status, branch, remotes, existing worktrees, and task-owned code.
   Follow the shared skill baseline in `SKILLS.md`.
3. Preserve user work and distinguish pre-existing failures from regressions.
4. Apply YAGNI: check the existing owner before adding anything.
5. Implement one bounded outcome and verify it proportionately.
6. Review the diff for accidental scope, secrets, generated output, and stale
   context.
7. Complete the publication and live verification steps below.
8. Update the active checklist with evidence, blockers, and the next concrete
   action. Record the observed branch, commit, and live deployment.

## Control-plane update triggers

Update the narrowest canonical file in the same change when any durable fact
changes:

- project goal, non-goal, user workflow, or supported surface;
- module ownership, architecture boundary, external contract, or schema;
- required skill route or verified fallback;
- acceptance criterion, validation command, evidence limit, or release gate;
- security, privacy, safety, licensing, or publication boundary;
- durable decision or repeatedly rediscovered failure mode.

Keep chat transcripts, daily narration, raw logs, private machine paths,
speculative ideas, secrets, and participant data out of durable policy. Keep
short last-observed branch/commit state, blockers, and next action in the active
task handoff owner. Recheck that state at the next session; Git and source
remain authoritative.

## Git checkpoints and publication

Use Git history for versions and rollback. Reuse native Codex worktrees; use
`superpowers-using-git-worktrees` when substantial work needs isolation. Never
create duplicate source folders for versioning. Preserve uncommitted work and
require explicit authorization before destructive resets or worktree removal.

- Inspect status and diff before and after edits.
- Stage explicit paths; never absorb unrelated work to make the tree clean.
- Keep one coherent concern per commit and checkpoint meaningful milestones.
- The user has granted standing authorization to publish each task's completed,
  verified public project changes to this repository. Do this before handoff,
  without a separate publish request. Read-only tasks and work the user
  explicitly keeps private or local are exempt.
- Update the guide in `docs/` whenever the task changes public functionality,
  usage, examples, downloads, or assets. For changes that leave public content
  current, keep it as-is and still verify the live site after publication.
- Integrate the task commits into `origin/main` through the repository's normal
  branch or PR workflow. GitHub Pages publishes from `main:/docs`. Wait for the
  deployment and complete the [Pages completion gate](./VERIFICATION.md#pages-completion-gate).
- Never force-push, rewrite shared history, bypass branch protection or secret
  scanning, or publish unrelated, private, or known-broken material.
- Fix task-related deployment or UI failures and repeat the checks. If an
  external blocker prevents completion, report the exact blocker and preserve
  the verified local work.

## Self-review

Run `for-ai/scripts/check-context.ps1`. Then review control-plane changes for
contradictions, duplication, stale facts, oversized always-read material, and
rules that lack a current consumer. Consolidate or delete rather than append
forever.

## Itemized handoff

- Outcome and affected product surfaces.
- Intended files changed; unrelated work left untouched.
- Verification run, result, and evidence limitations.
- `for-ai/` update: yes/no and why.
- Commit SHA, branch, deployment run, live URL, and visual evidence reviewed.
- Remaining blocker or next smallest product decision.
