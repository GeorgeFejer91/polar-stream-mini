import traces from "./output-previews.js";

const ns = "http://www.w3.org/2000/svg";
const width = 360;
const height = 84;

function svgElement(name, properties = {}) {
  const node = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(properties)) node.setAttribute(key, value);
  return node;
}

const formatter = new Intl.NumberFormat("en", { maximumSignificantDigits: 4 });
const lineIds = new Set([
  "raw_ecg", "raw_acc", "acc_magnitude", "adr_pca_waveform", "adr_axis_mean_difference",
  "adr_axis_difference_magnitude", "adr_moving_average_difference", "adr_pca_relative_amplitude",
  "adr_pca_quality", "adr_pca_calibration",
]);
const eventIds = new Set(["adr_axis_difference_event", "signal_status", "all_in_one"]);

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.dataset.visible = String(entry.isIntersecting);
});
for (const scene of document.querySelectorAll(".h10-transfer, .h10-breathing")) observer.observe(scene);

const h10Breathing = document.querySelector("figure.h10-breathing");
if (h10Breathing) prepareH10Breathing(h10Breathing);

function prepareH10Breathing(scene) {
  const channels = ["x", "y", "z"].map(axis => traces["raw_acc_" + axis].samples
    .filter(([seconds]) => seconds >= 3.5 && seconds <= 7.6));
  const samples = channels[0].map((_, index) => channels.map(channel => channel[index][1]));
  const last = samples.length - 1;
  const readouts = [...scene.querySelectorAll(".h10-acc-readout")];

  const path = (left, span, heightAt) => samples.map((row, index) => (
    (index === 0 ? "M" : "L") + (left + span * index / last).toFixed(1) + " " + heightAt(row, index).toFixed(1)
  )).join("");
  const baselines = [0, 0, 1000];
  scene.querySelectorAll(".h10-acc-wave").forEach((trace, axis) => {
    const center = 60 + axis * 20;
    trace.setAttribute("d", path(204, 56, row => center - (row[axis] - baselines[axis]) / 5));
  });

  // Use the change from the first trough to the inhale peak as the projection axis.
  const origin = samples[0];
  const direction = samples[Math.round(last / 2)].map((value, axis) => value - origin[axis]);
  const length = Math.hypot(...direction) || 1;
  const projected = samples.map(row => row.reduce(
    (sum, value, axis) => sum + (value - origin[axis]) * direction[axis] / length, 0,
  ));
  const low = Math.min(...projected);
  const span = Math.max(...projected) - low || 1;
  scene.querySelector(".h10-breath-wave").setAttribute("d", path(10, 104, (_, index) =>
    104 - 46 * (projected[index] - low) / span));

  scene.addEventListener("animationstart", event => {
    if (event.target !== scene || event.animationName !== "run-h10-breath") return;
    const playback = scene.getAnimations().find(animation => animation.animationName === event.animationName);
    if (!playback) return;
    let previous = -1;
    function updateReadouts() {
      if (playback.playState === "idle") return;
      const progress = playback.effect.getComputedTiming().progress ?? 0;
      const index = Math.min(last, Math.floor(progress * last));
      if (index !== previous) {
        readouts.forEach((readout, axis) => { readout.textContent = samples[index][axis]; });
        previous = index;
      }
      requestAnimationFrame(updateReadouts);
    }
    updateReadouts();
  });
}

export function makePreview(metric) {
  const group = document.createElement("div");
  group.className = "metric-charts";
  if (metric.id === "raw_acc") {
    for (const axis of ["x", "y", "z"]) {
      group.append(drawTrace(metric, traces["raw_acc_" + axis], axis.toUpperCase()));
    }
  } else {
    group.append(drawTrace(metric, traces[metric.id]));
  }
  return group;
}

function drawTrace(metric, { seconds, samples }, axis = "") {
  const values = samples.map(([, value]) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  let bounds = [low, high];
  if (["0/1", "0–1"].includes(metric.unit)) bounds = [0, 1];
  if (metric.unit === "class") bounds = [-2, 1];
  const [min, max] = bounds;
  const plot = document.createElement("figure");
  plot.className = "signal";
  plot.dataset.trace = metric.id + (axis ? "-" + axis : "");
  const mode = eventIds.has(metric.id) ? "events" : lineIds.has(metric.id) ? "line" : "step";
  plot.dataset.mode = mode;
  plot.style.setProperty("--duration", Math.min(24, Math.max(6, seconds)) + "s");
  const label = axis ? metric.label + " " + axis : metric.label;
  const span = max === min ? formatter.format(min) : formatter.format(min) + " to " + formatter.format(max);
  const caption = document.createElement("figcaption");
  caption.className = "plot-caption";
  const valueLabel = document.createElement("span");
  const timeLabel = document.createElement("span");
  const channel = axis || metric.plotLabel;
  valueLabel.textContent = (channel ? channel + " · " : "") + span + " " + metric.unit;
  timeLabel.textContent = seconds + " s clip";
  caption.append(valueLabel, timeLabel);

  const svg = svgElement("svg", {
    viewBox: "0 0 " + width + " " + height, preserveAspectRatio: "none",
    role: "img", "aria-label": "Simulated " + label + ", " + span + " " + metric.unit + ", " + seconds + " second clip",
  });
  svg.append(svgElement("path", { class: "plot-grid", d: "M0 21H360 M0 42H360 M0 63H360" }));
  const track = svgElement("g", { class: "trace-track" });
  const strip = svgElement("g");
  const y = value => max === min ? 42 : 75 - (value - min) / (max - min) * 66;
  const xy = samples.map(([time, value]) => [+(time / seconds * width).toFixed(2), +y(value).toFixed(2)]);

  if (mode === "events") {
    for (const [x, eventY] of xy) {
      strip.append(svgElement("path", { class: "event-stem", d: "M" + x + " 80V" + eventY }));
      strip.append(svgElement("circle", { class: "event-dot", cx: x, cy: eventY, r: 2.8 }));
    }
  } else {
    const [firstX, firstY] = xy[0];
    const path = ["M" + firstX + " " + firstY];
    for (const [x, sampleY] of xy.slice(1)) {
      path.push(mode === "step" ? "H" + x + "V" + sampleY : "L" + x + " " + sampleY);
    }
    if (mode === "step") path.push("H" + width);
    strip.append(svgElement("path", { class: "wave", d: path.join("") }));
  }
  const repeat = strip.cloneNode(true);
  repeat.setAttribute("transform", "translate(" + width + " 0)");
  track.append(strip, repeat);
  svg.append(track);
  plot.append(svg, caption);
  observer.observe(plot);
  return plot;
}
