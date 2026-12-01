# Polar Stream Mini

Polar Stream Mini connects one Polar H10 over Bluetooth and publishes ECG,
three-axis acceleration, heart rate, RR intervals, and selected real-time
metrics to Lab Streaming Layer (LSL).

[Quick start and complete signal reference](https://georgefejer91.github.io/polar-stream-mini/) ·
[Live ACC breathing playground](https://georgefejer91.github.io/polar-stream-mini/#acc-breathing) ·
[Windows x64 releases and checksums](https://github.com/GeorgeFejer91/polar-stream-mini/releases)

## Use it

Install the Windows app, connect your H10, and choose your outputs. Open an LSL
receiver such as LabRecorder to record. **Mock** opens a separate app instance
that streams synthetic signals over real LSL. Each node handles one strap.

In the current source, the default outputs include raw ECG at 130 Hz, three-axis ACC at 200 Hz, heart
rate, RR intervals, and link events. The optional ACC-derived set has two
chest-motion waveforms and two exploratory breath-phase classifiers.
Individual outlets can run alongside an optional sparse All-in-one outlet.

The browser playground connects directly to the strap's accelerometer in
Chrome. It compares calibrated waveform and motion-driven circle control and
includes simulation for trying the controls without a sensor.

## Build on Windows x64

Use the Rust MSVC toolchain, Visual Studio C++ Build Tools, and Node.js.

```powershell
npm ci
cargo test --workspace --locked
Push-Location apps/polar-stream-mini
npm exec -- tauri build --bundles nsis --ci -- --locked
Pop-Location
```

The NSIS bundle lands in `target/release/bundle/nsis/`. It includes liblsl,
its Windows runtime dependencies, the offline WebView2 installer, and the
synthetic ECG used by Mock mode.

Regenerate the Pages catalog with
`cargo run --locked -p polar-h10-metrics --example export_catalog -- docs/metric-catalog.js`.
Generate the SVG preview data from the bundled synthetic ECG and the Rust
metric engine with
`cargo run --release --locked -p polar-h10-metrics --example export_previews -- docs/output-previews.js`.
To check the site after `npm ci`, run `npx playwright install chromium`
and `npm run validate:docs`.

## Source

Extracted from [Polar-Mini-Stream v0.6.11](https://github.com/GeorgeFejer91/Polar-Mini-Stream/tree/13638f529d8c6dad771c3acf9088c79c628fa757).
The standalone workspace builds the Polar Mini application and keeps the
shared Rust crates it uses. The Windows bundle identifier and Polar LSL
contracts carry over from the original app.

MIT licensed. Bundled components have their own
[notices](apps/polar-stream-mini/resources/THIRD_PARTY_NOTICES.txt).
