# Polar Stream Mini

Standalone one-device Polar H10 BLE-to-LSL applet. The UI is intentionally a
compact transparent-shell window with its own install, settings, and process.

- Raw ECG, raw accelerometer, heart rate, and RR intervals start checked.
  The mini window lets the operator uncheck them.
- A fresh installation selects **Chest Motion**, **Chest Motion DT**, and
  **Flowborne** (breath phase), plus the three required PCA/Phan quality and
  validity companions. All-in-one and other derived metrics start off. Saved
  selections continue to take precedence on later launches and upgrades.
- Other outputs: Polar metrics including Excite-O-Meter and four continuous
  accelerometer-derived respiration (ADR) candidates: signed PCA projection,
  Flowborne-style moving-average difference, signed Phan-window difference,
  and the original rectified Phan score. Readiness/quality companions are added
  with each candidate. Phase, rate, and dynamics remain separate metrics.
  See [the chest-motion reference](https://georgefejer91.github.io/polar-stream-mini/#breathing).
- Checking a realtime metric saves it as a default for future launches and
  applies it to its individual LSL outlet. **Use study defaults** explicitly
  restores the four direct signals, the two study-compatible waveforms, Flowborne
  and required companions, and turns All-in-one off. **Add more metrics** opens the full Polar Mini selection
  catalog over the current window.
- Resize the applet from any edge or corner. Control groups, spacing, and type
  expand or compress with both dimensions without a main-window scrollbar.
  Click an overlong status value, or focus it and press Enter, to read its full
  text in a dialog.
- Optional **All-in-one recording stream** adds one sparse fixed-channel LSL
  outlet alongside the individual outlets. Its checkbox is the sole control for
  that extra stream. It includes raw ECG, ACC, heart rate, RR, signal events,
  and the derived metrics selected for individual outlets.
  Missing fields in each row are NaN. Individual outlets retain their own
  timing for feedback; the combined outlet preserves acquisition order and
  clamps overlapping timestamps to the next microsecond.
- Saved Single-mode preferences migrate to separate outlets plus All-in-one.
- Changing the All-in-one choice, stream name, or optional metrics replaces active LSL outlets
  without disconnecting the H10 or pausing its sample worker. If replacement
  fails, the previous healthy outlets continue publishing.
- Startup: opt-in **Start with PC** registration plus default automatic
  reconnection to the last successfully connected H10.
- Memory: app-local stream name, reconnect preference, selected
  metrics, and last H10.
- Multi-device use: launch multiple app instances.
- Device battery: a miniature battery icon and percentage in the title bar,
  immediately left of minimize and close, show the reading reported at
  connection. The meter is red at 0–20%, orange at 21–50%, and green at 51–100%.
  `—` means disconnected or unavailable; mock windows hide the indicator.
- Mocking: **Mock** launches an independent, automatically streaming applet.
  Its 130 Hz ECG replays a bundled, 60-minute NeuroKit2 ECGSYN recording and
  loops after one hour. Its 200 Hz raw ACC approximates a 4-second inhale,
  4-second hold, 4-second exhale, and 4-second hold cycle; HR/RR and derived
  metrics remain synthetic. Mock mode starts with the same minimal study
  selection as a fresh installation. All mock outputs use
  real LSL publication; its PID-suffixed stream name and settings are
  session-only. Regenerate the ECG fixture with
  `python scripts/generate_polar_mini_mock_ecg.py` and NeuroKit2 0.2.13.
- Without a connected H10, the regular app does not publish invented sensor
  measurements; use the clearly labeled Mock window for synthetic data.
- Live state: after samples are flowing through a healthy LSL outlet, the three
  outline rings emit a restrained breathing beacon; connected-only state does
  not animate.
- Logo: `icons/app-icon.svg`, preserving the original Polar Stream geometry and
  changing only its palette to Polar red, black, and white.
