# Verification

Run UI and native checks in the background. Use headless Playwright for Pages
and a separate Windows desktop/session or VM for native GUI tests. Never
launch an installer on the user's active desktop or replace the user's
installed application as part of a test.

## Source and site

```powershell
cargo fmt --all -- --check
cargo test --workspace --locked
cargo run --locked -p polar-h10-metrics --example export_catalog -- docs/metric-catalog.js --check
cargo run --release --locked -p polar-h10-metrics --example export_previews -- docs/output-previews.js --check
npm run validate:docs
node --test scripts/breathing.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File for-ai/scripts/check-context.ps1 -ProjectRoot . -RequireRemote
```

Use the same browser test with the deployed Pages URL as its argument. Verify
that Pages served the published source revision and the release download
resolves to the expected asset. The test covers the guide sections, keyboard
focus, sidebar and docked phone navigation, all output descriptions and
reference links, SVG playback and pause, reduced motion, catalog filtering,
stretch spacing, the inline ACC playground, its simulation and legacy URL redirect, and reflow from
320 to 1440 pixels with enlarged text.

The same check exercises the embedded desktop preview, including its
simulated sessions, settings, metric dialog, pointer and touch dragging from
the title bar, stable Pretext text placement, keyboard movement, and window
controls. It checks that dragging preserves the window width at 320 CSS pixels
and that the preview returns after 20 seconds of idle time with and without
motion.
The local `npm run validate:docs` also checks the generated preview files
against the desktop UI and metric selection sources.

## Installer

Use the locked NSIS command in the root README. Inspect the exact installer
for the Polar executable, bundled liblsl and dependencies, synthetic ECG and
offline WebView2 installer. Record SHA-256. Run Mock from the delivered
payload on an isolated desktop and use pylsl to read the advertised raw and
derived outlets. For an installer lifecycle check, use an isolated test
Windows account/VM and verify install, launch, upgrade and uninstall there.
Report signed distribution, physical BLE and respiratory validation
separately from those checks.
