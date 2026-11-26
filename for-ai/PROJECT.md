# Project contract

## Purpose

Publish Polar H10 ECG, X/Y/Z acceleration, heart rate, RR intervals, and
selected derived metrics over LSL from one independent Tauri desktop app.
Ship a Windows x64 installer and a public single-page signal reference.

## Architecture

- `apps/polar-stream-mini/` is the only desktop app and installer entry point.
- `crates/` retains the local dependency closure of the imported runtime.
  The shared runtime and publisher still contain Vernier internals. There is
  no Vernier app or installer in this workspace.
- `docs/` owns the one-page GitHub Pages site. The Rust catalog exporter
  generates its Polar-only variables. User-facing prose explains the direct
  H10 channels, derived outputs, in-app battery reading, link events and
  sparse All-in-one format.
- `for-ai/` holds durable project context. Local logs, downloads and test
  output stay in `.for-ai-local/` or `target/`.

## Compatibility

Source baseline is Polar-Mini-Stream at
`13638f529d8c6dad771c3acf9088c79c628fa757` (tag `v0.6.11`). The initial
standalone release is `v0.6.12`, with the same bundle identifier
`dev.georgefejer.polarstreammini`, saved settings, source identities, sample
rates and output contracts. The desktop metric guide opens this project's
Pages reference. Derived respiratory and activation outputs retain their
research-only interpretation limits.

## Acceptance

- [ ] Independent repository with one Tauri app, pinned local runtime
  dependencies, and a current catalog.
- [ ] Windows x64 NSIS installer published on the new repository with SHA-256
  and verified executable, liblsl, mock data and offline WebView2 contents.
- [ ] Live GitHub Pages URL serves the intended single page with working
  sidebar, catalog controls, and installer download.

Record observable results here. Keep installed-upgrade, physical H10 and
independent respiratory-reference evidence separate from mock and build checks.
