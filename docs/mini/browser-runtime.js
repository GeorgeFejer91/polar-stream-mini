// Browser implementation of the desktop UI's command and window contract.
(() => {
  const params = new URLSearchParams(location.search);
  const mockMode = params.get("mode") !== "device";
  const id = params.get("window") || "1";
  const storageKey = `polar-stream-mini.preview.${mockMode ? "mock" : "device"}.${id}`;
  const { direct, study, miniOnly } = window.MiniMetricSelection;
  const metricOptions = window.PolarMetricCatalog
    .filter(metric => !["Pedometer", "Vernier"].includes(metric.category)
      && (direct.includes(metric.id) || metric.selectionTier === "release" || miniOnly.includes(metric.id)
        || ["Breathing", "Breathing dynamics"].includes(metric.category)))
    .map(metric => ({
      ...metric,
      direct: direct.includes(metric.id),
      defaultIncluded: direct.includes(metric.id) || study.includes(metric.id),
    }));
  const device = { id: "simulated-h10", name: "Simulated Polar H10", rssi: -52 };
  let preferences = {
    streamName: mockMode ? `Polar-H10-Mini-Mock-${1233 + Number(id)}` : "Polar-H10-Mini",
    polarOutputs: [...direct, ...study],
    autoConnect: true,
    outputMode: "separateStreams",
    lastDevice: null,
  };
  let autostart = false;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved) {
      preferences = saved.preferences;
      autostart = saved.autostart;
    }
  } catch {
    // A standalone file can run with storage disabled.
  }

  let channel;
  let session;
  let sampleTimer;
  let connectionTimer;
  const notify = (kind, detail = {}) => {
    window.frameElement?.dispatchEvent(new CustomEvent("mini-preview", { detail: { kind, ...detail } }));
  };
  const emit = event => channel?.onmessage?.(event);

  function store() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ preferences, autostart }));
    } catch {
      // Keep preferences for the life of this window.
    }
  }

  function updatePreferences(input) {
    if (!input.streamName) throw new Error("Stream name required");
    const changed = preferences.streamName !== input.streamName
      || preferences.polarOutputs.join() !== input.polarOutputs.join();
    preferences = { ...preferences, ...input };
    store();
    return changed;
  }

  const lsl = () => `Publishing ${preferences.polarOutputs.length + 1} LSL streams · simulated`;

  function stop() {
    clearInterval(sampleTimer);
    clearTimeout(connectionTimer);
    session = null;
    return { connected: false, lsl: "Off" };
  }

  function start(input) {
    updatePreferences(input);
    stop();
    const deviceName = mockMode ? "Connected" : device.name;
    session = { connected: true, deviceId: mockMode ? "mock-h10" : device.id, deviceName, lsl: lsl() };
    if (!mockMode) {
      preferences = { ...preferences, lastDevice: { id: device.id, name: deviceName } };
      store();
    }
    const started = performance.now();
    connectionTimer = setTimeout(() => emit({
      kind: "connection", connected: true, deviceName, batteryPercent: mockMode ? null : 84,
    }), 0);
    sampleTimer = setInterval(() => {
      const seconds = (performance.now() - started) / 1000;
      emit({
        kind: "samples", lsl: lsl(),
        ecgSamples: Math.floor(seconds * 130), accSamples: Math.floor(seconds * 200),
        heartRatePackets: Math.floor(seconds * 1.15),
      });
    }, 250);
    return session;
  }

  const commands = {
    attach_events: ({ events }) => { channel = events; },
    get_bootstrap: () => ({ mockMode, preferences, metrics: metricOptions }),
    scan_devices: async () => {
      await new Promise(resolve => setTimeout(resolve, 320));
      return [device];
    },
    get_autostart: () => autostart,
    set_autostart: ({ enabled }) => {
      autostart = enabled;
      store();
      return autostart;
    },
    save_preferences: ({ preferences: input }) => {
      const applied = updatePreferences(input) && Boolean(session);
      return { preferences, applied, message: applied ? "Saved and applied to simulated outlets" : "Saved" };
    },
    connect_device: ({ preferences: input }) => start(input),
    connect_remembered: () => start(preferences),
    start_mock_stream: ({ preferences: input }) => start(input),
    disconnect_device: stop,
    open_metrics_guide: () => notify("guide"),
    open_new_node: () => {
      notify("open", { mode: "device" });
      return { message: "Opened preview node" };
    },
    open_mock_node: () => {
      notify("open", { mode: "mock" });
      return { message: "Opened mock preview" };
    },
    close_app: () => {
      stop();
      notify("close");
    },
  };

  window.__TAURI__ = {
    core: {
      Channel: class {},
      invoke: async (name, payload) => {
        if (!Object.hasOwn(commands, name)) throw new Error(`Unavailable preview command: ${name}`);
        return commands[name](payload);
      },
    },
    dpi: { LogicalSize: class { constructor(width, height) { Object.assign(this, { width, height }); } } },
    window: {
      getCurrentWindow: () => ({
        minimize: async () => notify("minimize"),
        setSize: async size => notify("fit", size),
      }),
    },
  };

  document.addEventListener("DOMContentLoaded", () => {
    const node = document.querySelector("#mini-node");
    const title = document.querySelector(".node-title");
    const menu = document.querySelector("#context-menu");
    title.tabIndex = 0;
    title.setAttribute("role", "button");
    title.setAttribute("aria-label", "Move preview window");
    title.setAttribute("aria-description", "Use the arrow keys to move or Home to return to the preview area.");
    title.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight Home");
    title.title = "Drag to move";
    title.addEventListener("click", event => {
      if (event.detail === 0) notify("position-control");
    });
    title.addEventListener("keydown", event => {
      const step = event.shiftKey ? 100 : 24;
      const movement = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (Object.hasOwn(movement, event.key)) {
        const [dx, dy] = movement[event.key];
        notify("nudge", { dx, dy });
      } else if (event.key === "Home") {
        notify("dock");
      } else if (event.key === "Enter" || event.key === " ") {
        notify("position-control");
      } else {
        return;
      }
      event.preventDefault();
    });

    let pointer;
    document.addEventListener("focusin", () => notify("activate"));
    document.addEventListener("pointerdown", () => notify("activate"), true);
    document.addEventListener("keydown", () => notify("activate"), true);
    document.addEventListener("wheel", () => notify("activate"), { passive: true });
    node.addEventListener("pointerdown", event => {
      const grip = event.target.closest("[data-resize-direction]");
      const handle = event.target.closest(".node-surface > header")
        || (event.pointerType === "mouse" && event.target.hasAttribute("data-tauri-drag-region"));
      if (!event.isPrimary || event.button !== 0 || (!grip
        && (!handle || event.target.closest("button, input, select, label, [data-text-fit=reveal]")))) return;
      pointer = { id: event.pointerId, x: event.screenX, y: event.screenY };
      node.setPointerCapture(pointer.id);
      notify("drag-start", { direction: grip?.dataset.resizeDirection });
    });
    node.addEventListener("pointermove", event => {
      if (pointer?.id !== event.pointerId) return;
      notify("drag-move", { dx: event.screenX - pointer.x, dy: event.screenY - pointer.y });
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      node.addEventListener(type, event => {
        if (pointer?.id !== event.pointerId) return;
        pointer = null;
        notify("drag-end");
      });
    }

    let menuInvoker;
    node.addEventListener("contextmenu", event => {
      menuInvoker = event.target;
      queueMicrotask(() => menu.querySelector("button").focus());
    });
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        (menuInvoker?.tabIndex >= 0 ? menuInvoker : title).focus();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        [...menu.querySelectorAll("button")].find(button => button !== document.activeElement).focus();
      }
    });
    document.querySelector("#node-phase").setAttribute("aria-live", "polite");
    const root = document.documentElement;
    const sendTheme = () => notify("theme", { theme: root.dataset.theme });
    new MutationObserver(sendTheme).observe(root, { attributeFilter: ["data-theme"] });
    sendTheme();
    notify("ready");
  });
})();
