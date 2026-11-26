# Decision log

Record only durable choices whose rationale future agents would otherwise have
to rediscover. Source and tests remain the authority for implementation facts.

## D-0001 — Minimal control plane before product scaffolding

- Date: 2026-11-26
- Status: Accepted
- Context: The project needs a predictable AI entrypoint without choosing an
  application stack or inventing product structure prematurely.
- Decision: Use a short root `AGENTS.md` that routes to a lowercase `for-ai/`
  control plane. Keep product output outside that folder and add project files,
  skills, and protocols only for current requirements.
- Consequences: New agents get a reliable map and readiness gates. The first
  product task must still choose the smallest suitable output structure.
- Supersedes: None

## D-0002 — Polar-only product workspace and distribution

- Date: 2026-11-26
- Status: Accepted
- Context: The combined Mini repository published both Polar and Vernier.
- Decision: Import the published Polar Mini's complete build closure, retaining
  its native runtime and LSL contract, and ship one Polar application. Publish
  the static signal reference from main:/docs and binaries through Releases.
- Consequences: The app guide and site live in this repository. The existing
  Windows bundle identifier keeps installer and settings continuity.

## Record format

For later decisions, add one compact entry with:

- identifier and title;
- date and status (`Proposed`, `Accepted`, `Superseded`, or `Rejected`);
- context;
- decision;
- consequences;
- supersession link when applicable.

Do not rewrite accepted history to hide a changed direction. Add a superseding
decision and link both entries.
