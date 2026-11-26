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
powershell -NoProfile -ExecutionPolicy Bypass -File for-ai/scripts/check-context.ps1 -ProjectRoot . -RequireRemote
```

Use the same browser test with the deployed Pages URL as its argument. Verify
that Pages served the published source revision and the release download
resolves to the expected asset. The test covers section navigation, keyboard
focus, reduced motion, catalog completeness and filtering, and responsive
reflow from 320 to 1440 pixels.

## Installer

Use the locked NSIS command in the root README. Inspect the exact installer
for the Polar executable, bundled liblsl and dependencies, synthetic ECG and
offline WebView2 installer. Record SHA-256. Run Mock from the delivered
payload on an isolated desktop and use pylsl to read the advertised raw and
derived outlets. For an installer lifecycle check, use an isolated test
Windows account/VM and verify install, launch, upgrade and uninstall there.
Report signed distribution, physical BLE and respiratory validation
separately from those checks.
