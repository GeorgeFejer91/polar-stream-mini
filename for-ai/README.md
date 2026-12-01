# polar-stream-mini agent control plane

Read this file first. It is a router, not the complete project manual.

## Purpose

`for-ai/` separates AI orchestration from product output. Store durable project
context, skill routing, decisions, verification rules, and agent workflows
here. Keep product source, shipped assets, end-user documentation, and final
deliverables outside this directory.

## Authority order

1. System, developer, and current user instructions.
2. Applicable law, safety, privacy, and external contracts.
3. This repository's verified source, tests, schemas, and configuration.
4. Current canonical documents in `for-ai/`.
5. Historical decisions and external references.

If authorities disagree, stop and surface the conflict. Do not silently choose
the easiest interpretation.

## Read by task

| Need | Read |
| --- | --- |
| Scope, goals, boundaries, architecture, current state | [`PROJECT.md`](./PROJECT.md) |
| GitHub Pages layout, typography, links, motion, and rendered review | [`WEBSITE-FORMATTING.md`](./WEBSITE-FORMATTING.md) |
| Which installed skills apply and in what order | [`SKILLS.md`](./SKILLS.md) |
| Acceptance criteria, commands, gates, evidence limits | [`VERIFICATION.md`](./VERIFICATION.md) |
| Session loop, updates, Git publication, handoff | [`WORKFLOW.md`](./WORKFLOW.md) |
| Why a durable choice was made or superseded | [`DECISIONS.md`](./DECISIONS.md) |

Do not read every file by default. Read this router, then only what the current
task touches.

## Session loop

Resume the durable project goal and active checklist first. Use the shared
baseline in `SKILLS.md`; GSD owns active phase state when present. Before ending,
leave evidence, blockers, and a concrete next action in that same state owner.

1. Resolve the repository root and inspect Git status before changing anything.
2. State the requested observable outcome and select the task-owned documents,
   skills, and verification gates.
3. Inspect the existing owner before adding code, files, dependencies, or
   abstractions.
4. Make the smallest complete change and preserve unrelated work.
5. Keep the public guide and assets current with the task. Update the
   narrowest control-plane file when a durable fact changed.
6. For every publishable change, run the preflight, publish to GitHub Pages,
   and visually review the live revision before handoff. Follow
   [the publication workflow](./WORKFLOW.md#git-checkpoints-and-publication)
   and [the Pages completion gate](./VERIFICATION.md#pages-completion-gate).
7. Report the published revision, live URL, visual verification, and any
   blocker.

## New-project state

Created: 2026-11-26
Repository: https://github.com/GeorgeFejer91/polar-stream-mini
Visibility at initialization: public

The desktop app is in apps/polar-stream-mini/. The GitHub Pages site publishes from docs/ on main.
