import traces from "./output-previews.js?v=recorded-polar";

const ns = "http://www.w3.org/2000/svg";
const width = 360;
const height = 84;

function svgElement(name, properties = {}) {
  const node = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(properties)) node.setAttribute(key, value);
  return node;
}

const formatter = new Intl.NumberFormat("en", { maximumSignificantDigits: 4 });
const lineIds = new Set(["raw_ecg", "raw_acc", "adr_pca_waveform", "adr_axis_difference_magnitude"]);

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.dataset.visible = String(entry.isIntersecting);
});
for (const scene of document.querySelectorAll(".h10-transfer, .h10-breathing")) observer.observe(scene);

const h10Breathing = document.querySelector("figure.h10-breathing");
if (h10Breathing) prepareH10Breathing(h10Breathing);
const h10Ecg = document.querySelector(".h10-transfer");
if (h10Ecg) prepareH10Ecg(h10Ecg);

function overviewPath(samples, seconds, left, span, top, range) {
  const values = samples.map(([, value]) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const level = value => high === low ? 0.5 : (value - low) / (high - low);
  const d = samples.map(([time, value], index) =>
    (index === 0 ? "M" : "L") + (left + span * time / seconds).toFixed(2) + " "
    + (top + range * (1 - level(value))).toFixed(2)
  ).join("");
  return { d, level };
}

function watchLoop(target, animationName, update) {
  target.addEventListener("animationstart", event => {
    if (event.target !== target || event.animationName !== animationName) return;
    const playback = target.getAnimations().find(animation => animation.animationName === animationName);
    if (!playback) return;
    let previous;
    function frame() {
      if (playback.playState === "idle") return;
      const progress = playback.effect.getComputedTiming().progress ?? 0;
      if (progress !== previous) update(progress);
      previous = progress;
      requestAnimationFrame(frame);
    }
    frame();
  });
}

function prepareH10Ecg(scene) {
  const { seconds, samples } = traces.raw_ecg;
  const path = scene.querySelector(".h10-trace");
  path.setAttribute("d", overviewPath(samples, seconds, 191, 104, 67, 36).d);
  const rates = traces.heart_rate.samples.filter(([time]) => time < seconds);
  const average = Math.round(rates.reduce((sum, [, bpm]) => sum + bpm, 0) / rates.length);
  scene.querySelector(".h10-heart-rate").textContent = average + "/min";
  watchLoop(path, "draw-h10-trace", progress => {
    const time = progress * seconds;
    const beat = rates.findLast(([stamp]) => stamp <= time);
    const age = beat ? time - beat[0] : Infinity;
    scene.style.setProperty("--h10-beat", Math.max(0, 1 - age / 0.17));
  });
}

function prepareH10Breathing(scene) {
  const seconds = 10;
  const channels = ["x", "y", "z"].map(axis => traces["raw_acc_" + axis].samples
    .filter(([time]) => time < seconds));
  const readouts = [...scene.querySelectorAll(".h10-acc-readout")];
  scene.querySelectorAll(".h10-acc-wave").forEach((trace, axis) => {
    trace.setAttribute("d", overviewPath(channels[axis], seconds, 204, 56, 53 + axis * 20, 14).d);
  });
  const waveform = traces.adr_pca_waveform.samples.filter(([time]) => time < seconds);
  const { d, level } = overviewPath(waveform, seconds, 10, 104, 58, 46);
  scene.querySelector(".h10-breath-wave").setAttribute("d", d);
  let previousIndex = -1;
  function update(progress) {
    const time = progress * seconds;
    const index = Math.max(0, channels[0].findLastIndex(([stamp]) => stamp <= time));
    if (index !== previousIndex) {
      readouts.forEach((readout, axis) => { readout.textContent = channels[axis][index][1]; });
      previousIndex = index;
    }
    const point = Math.max(0, waveform.findLastIndex(([stamp]) => stamp <= time));
    const [stamp, value] = waveform[point];
    const [nextStamp, nextValue] = waveform[point + 1] ?? [seconds, value];
    const fraction = Math.max(0, (time - stamp) / (nextStamp - stamp));
    scene.style.setProperty("--h10-expansion", level(value + (nextValue - value) * fraction));
  }
  update(0);
  watchLoop(scene, "run-h10-breath", update);
}

export function makePreview(metric) {
  const group = document.createElement("div");
  group.className = "metric-charts";
  if (metric.id === "raw_acc") {
    for (const axis of ["x", "y", "z"]) {
      group.append(drawTrace(metric, traces["raw_acc_" + axis], axis.toUpperCase()));
    }
  } else if (metric.id === "signal_status") {
    group.textContent = "Link events were not recorded in the ResPyra excerpt.";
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
  if (metric.unit === "class") bounds = [metric.id === "adr_moving_average_phase" ? -2 : -1, 1];
  const [min, max] = bounds;
  const plot = document.createElement("figure");
  plot.className = "signal";
  plot.dataset.trace = metric.id + (axis ? "-" + axis : "");
  const mode = metric.id === "all_in_one" ? "events" : lineIds.has(metric.id) ? "line" : "step";
  plot.dataset.mode = mode;
  plot.style.setProperty("--duration", seconds + "s");
  const label = axis ? metric.label + " " + axis : metric.label;
  const provenance = metric.id === "all_in_one" ? "Reconstructed packet events, "
    : metric.id.startsWith("raw_") ? "Recorded Polar H10 "
    : metric.id.startsWith("adr_") ? "Accelerometer-derived replay, " : "ECG-derived replay, ";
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
    role: "img", "aria-label": provenance + label + ", " + span + " " + metric.unit + ", " + seconds + " second clip",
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
