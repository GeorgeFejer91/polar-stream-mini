# Project contract

## Purpose

Publish Polar H10 ECG, X/Y/Z acceleration, heart rate, RR intervals, and
selected derived metrics over LSL from one independent Tauri desktop app.
Ship a Windows x64 installer and a public [single-page signal reference](./WEBSITE-FORMATTING.md#one-page-site).

## Architecture

- `apps/polar-stream-mini/` is the only desktop app and installer entry point.
- `crates/` retains the local dependency closure of the imported runtime.
  The shared runtime and publisher still contain Vernier internals. There is
  no Vernier app or installer in this workspace.
- `docs/` owns the GitHub Pages guide with a smooth-scroll menu,
  H10-to-LSL flowchart in the overview, searchable animated output catalog, and
  linked author–date references. The catalog lists native Polar H10 streams
  first, followed by derived and recording outputs. Independent cardiac and
  ACC filters and a cardiac metric picker apply across the catalog. Rust
  generates the metric definitions and calculates outputs from a cleared Polar
  H10 excerpt from the second ResPyra pilot. The browser replays the original
  ECG and acceleration values and the calculated output samples. The replay
  uses ECG-derived heart rate and RR. The multiplexed preview reconstructs
  packet and metric events. The recording did not capture Bluetooth Link
  events. The user's 2026-12-02 clearance covers the preview excerpt and
  calculated traces with relative timing. Keep the sources and warm-up
  samples local. The guide versions its stylesheet and preview module URLs so updated
  markup loads matching assets when older versions are cached.
- `docs/mini/` embeds the desktop interface in the guide. It simulates H10
  discovery, sample counters and LSL outlet status in the browser. The guide
  uses Pretext to move text around floating preview windows. The main preview
  returns to its original place after 20 seconds without interaction. Run
  `npm run sync:preview` when the desktop UI or its metric selection changes.
- `docs/index.html` hosts Breathing Playground between Outputs and References at `#acc-breathing`.
  Its assets in `docs/breathing/` use direct browser Bluetooth or simulation
  and keep sample processing in the tab. The former `/breathing/` path
  redirects to the guide section.
- `for-ai/` holds durable project context. Local logs, downloads and test
  output stay in `.for-ai-local/` or `target/`.

## Compatibility

Source baseline is Polar-Mini-Stream at
`13638f529d8c6dad771c3acf9088c79c628fa757` (tag `v0.6.11`). The initial
standalone release is `v0.6.12`, with the same bundle identifier
`dev.georgefejer.polarstreammini`, saved settings, source identities, sample
rates and output contracts. The desktop metric guide opens this project's
Pages reference. Mini offers raw XYZ acceleration and four optional ACC-derived
outputs. Chest Motion and Phan axis-difference are waveform approximations
with bundled readiness diagnostics. Flowborne-style phase and PCA phase are
exploratory classifiers pending respiratory reference validation. The app
drops retired selections when reading preferences and defaults to the four
direct signals. The shared metric engine retains other research implementations.

## Acceptance and release evidence

- [x] Independent public repository. One Tauri application, locked local
  runtime dependencies, catalog export drift check, and 215 passing Rust
  library tests (locked release profile).
- [x] Windows x64 NSIS installer published as
  [v0.6.12](https://github.com/GeorgeFejer91/polar-stream-mini/releases/tag/v0.6.12).
  The 301,736,459-byte asset's SHA-256 is
  `e24fc36a230237958fd54307bf6deef2ae551d2d18afaccb374c24b151669038`.
  Extraction confirmed executable 0.6.12, the bundled liblsl dependencies,
  mock ECG, and offline WebView2 installer. The extracted app launched on a
  private Win32 desktop. pylsl read finite samples on all seven default data
  outlets and resolved the Link outlet. The process closed successfully.
- [x] [Live GitHub Pages site](https://georgefejer91.github.io/polar-stream-mini/)
  passed the same headless Chrome checks as the local site. Published page
  assets matched the checkout, and the public installer link returned a
  Windows executable with a matching release checksum.

- [x] The animated guide passed its 2026-11-30 local and public browser checks
  at `af5e064d7a2275a40b9f48a36b3b84832aa5919b`. The live page showed
  all 59 outputs with 61 SVG traces and 19 linked references, including pause,
  reduced motion, keyboard focus, and 320–1440 px reflow. Catalog and trace
  regeneration checks passed, as did 60 Rust metrics unit tests. Deployed
  asset bytes matched main and the installer range request returned a PE
  executable. See the [Pages workflow run](https://github.com/GeorgeFejer91/polar-stream-mini/actions/runs/46454116298).
Installer release and initial Pages input: `1977facdfb07e7a1bc2645e7763c57da52b2a16e`.
The public repository uses `main`. The installer is unsigned. A full install,
upgrade and uninstall on a disposable Windows environment and physical H10
acquisition remain separate qualification work. The extracted mock smoke
does not establish respiratory validity.
