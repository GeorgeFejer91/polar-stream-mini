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
npm run validate:docs
node --test scripts/breathing.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File for-ai/scripts/check-context.ps1 -ProjectRoot . -RequireRemote
```

For changes to the recorded trace asset or exporter, run the
[recorded preview rebuild](../README.md#build-on-windows-x64) with `--check` and the cleared
local CSVs. Compare the raw ECG and acceleration values to the source samples
in order. Check that the asset carries relative times only and that the guide
labels heart rate and RR as ECG estimates and reports the missing Link events.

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

## Pages completion gate

Apply this gate for every [publishable task](./WORKFLOW.md#git-checkpoints-and-publication).

1. Before publishing, run `npm run validate:docs` and open rendered desktop and
   phone screenshots of the changed sections and interactions. Compare them to
   the applicable [website formatting rules](./WEBSITE-FORMATTING.md).
2. After integration into `main`, wait for a successful Pages deployment and
   verify its reported commit includes the task commits. Check the live HTML
   and changed assets against the deployed source. For updates to cached CSS
   or JavaScript, check that the served HTML loads the matching asset versions.
3. Run the existing browser suite with screenshots against the public URL.

   ```powershell
   $env:POLAR_DOCS_SCREENSHOT = '1'
   node scripts/validate_docs.mjs https://georgefejer91.github.io/polar-stream-mini/
   ```

4. Open and inspect the captured live screenshots. Capture any missing views.
   Review every guide section on desktop and phone, and exercise each changed
   or affected component in its relevant states and viewport sizes. Apply the
   [rendered review matrix](./WEBSITE-FORMATTING.md#rendered-review), including
   alignment, spacing, text fit, focus, motion, and overflow. Automated checks
   and screenshot capture alone do not establish visual compliance.
5. Record the live URL, deployed SHA, deployment run, screenshots reviewed,
   browser and viewport coverage, and any remaining gap. Fix task-related
   failures and repeat the live checks on the replacement deployment before
   reporting the task complete.

## Installer

Use the locked NSIS command in the root README. Inspect the exact installer
for the Polar executable, bundled liblsl and dependencies, synthetic ECG and
offline WebView2 installer. Record SHA-256. Run Mock from the delivered
payload on an isolated desktop and use pylsl to read the advertised raw and
derived outlets. For an installer lifecycle check, use an isolated test
Windows account/VM and verify install, launch, upgrade and uninstall there.
Report signed distribution, physical BLE and respiratory validation
separately from those checks.
