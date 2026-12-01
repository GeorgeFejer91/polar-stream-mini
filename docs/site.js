import { makePreview } from "./previews.js?v=h10-2";
import { metricReferences, references } from "./references.js";

const defaultIds = new Set([
  "raw_ecg", "raw_acc", "heart_rate", "rr_interval", "adr_pca_waveform",
  "adr_axis_mean_difference", "adr_moving_average_phase", "signal_status",
]);
const directIds = new Set(["raw_ecg", "raw_acc", "heart_rate", "rr_interval"]);
const outputs = [...window.PolarMetricCatalog, {
  id: "signal_status", label: "Link events", plotLabel: "signal_state", streamSuffix: "Link", unit: "code", category: "Recording",
  explainer: "The signal_state variable records 1 for Bluetooth signal lost and 2 for restored. The app keeps its outlets available during an unexpected disconnect, leaving sensor gaps in the recording.",
}, {
  id: "all_in_one", label: "All-in-one", plotLabel: "event_kind", streamSuffix: "AllInOne", unit: "code", category: "Recording",
  explainer: "An optional sparse outlet carries all raw channels and the selected derived metrics as well as an event_kind column. The plot shows event_kind: 1 ECG, 2 ACC, 3 HR/RR, 10 metric snapshot, 20 link lost, and 21 restored.",
  formula: "Raw columns: raw_ecg_uv, acc_x_mg, acc_y_mg, acc_z_mg, heart_rate_bpm, rr_interval_ms. Unused columns in each row are NaN. The combined outlet advances overlapping timestamps by one microsecond to preserve row order.",
}];

const search = document.querySelector("#search");
const family = document.querySelector("#family");
const count = document.querySelector("#metric-count");
const list = document.querySelector("#metric-list");

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function citations(node, ids) {
  node.classList.add("citations");
  const sorted = ids.toSorted((a, b) => references.get(a).citation.localeCompare(references.get(b).citation));
  for (const id of sorted) {
    const link = element("a", "(" + references.get(id).citation + ")");
    link.href = "#ref-" + id;
    node.append(" ", link);
  }
  return node;
}

for (const target of document.querySelectorAll("[data-refs]")) {
  citations(target, target.dataset.refs.split(" "));
}

const bibliography = document.querySelector("#bibliography");
for (const [id, entry] of [...references].sort((a, b) => a[1].author.localeCompare(b[1].author))) {
  const item = element("li");
  item.id = "ref-" + id;
  item.tabIndex = -1;
  item.append(entry.author + " (" + entry.year + "). ");
  if (entry.work) {
    item.append(entry.title + (entry.title.endsWith("?") ? " " : ". "), entry.issue.startsWith(" (pp.") || id === "fejer" ? "In " : "", element("cite", entry.work), entry.issue + ". ");
  } else {
    item.append(element("cite", entry.title), ". ");
  }
  const link = element("a", entry.url.startsWith("https://doi.org/") ? entry.url : "Source");
  link.href = entry.url;
  if (link.textContent === "Source") link.setAttribute("aria-label", "Source for " + entry.title);
  item.append(link);
  bibliography.append(item);
}

function groupName(metric) {
  if (directIds.has(metric.id)) return "H10 signals";
  if (metric.id === "acc_magnitude") return "Motion";
  return metric.category;
}

const groups = new Map();
for (const metric of outputs) {
  const name = groupName(metric);
  if (!groups.has(name)) groups.set(name, []);
  groups.get(name).push(metric);
}
const groupOrder = ["H10 signals", "ECG features", "Heart rate", "HRV & relaxation", "Coherence",
  "Motion", "Breathing", "Breathing dynamics", "Excitation (experimental)", "Recording"];
const rowsByGroup = [];
for (const name of groupOrder) {
  const metrics = groups.get(name);
  const group = element("div", "", "metric-group");
  if (name === "Breathing") group.id = "breathing";
  group.append(element("h3", name));
  family.add(new Option(name, name));

  const rows = [];
  for (const metric of metrics) {
    const row = element("article", "", "metric");
    row.id = "metric-" + metric.id;
    row.tabIndex = -1;
    row.setAttribute("aria-labelledby", "title-" + metric.id);
    const body = element("div", "", "metric-body stretch");
    const copy = element("div", "", "metric-copy");
    const header = element("h4", metric.label);
    header.id = "title-" + metric.id;
    const metadata = element("p", "", "metric-meta");
    const unit = metric.id === "all_in_one" ? "mixed units" : metric.unit;
    metadata.append(element("code", "Polar_" + metric.streamSuffix), " · " + unit);
    if (defaultIds.has(metric.id)) metadata.append(" · Default");
    const description = element("p", metric.explainer, "metric-description");
    if (metric.id === "raw_ecg") description.textContent = "Single-channel electrical potential in µV. The H10 sends samples at 130 Hz, showing the P wave, QRS complex and T wave in the simulated trace.";
    if (metric.id === "raw_acc") description.textContent = "Three sensor axes in milli-g, requested at 200 Hz. Each trace shows motion on its own axis. The Z-axis in this simulation includes a gravity offset because of the assumed sensor orientation.";
    if (metric.id === "adr_pca_waveform") description.append(" The outlet bundles PCA quality and validity.");
    if (metric.id === "adr_axis_mean_difference") description.append(" The outlet bundles detrending validity, PCA validity and PCA quality.");
    description.append(citations(element("span"), metricReferences(metric)));
    copy.append(header, metadata, description);
    body.append(copy, makePreview(metric));
    row.append(body);
    if (metric.formula && !directIds.has(metric.id)) {
      const details = element("details", "", "metric-details");
      const summary = element("summary");
      summary.append(element("span", metric.id === "all_in_one" ? "Channel and timestamp details" : "Formula"));
      const method = element("p");
      if (metric.id === "all_in_one") method.textContent = metric.formula;
      else method.append(element("code", metric.formula));
      details.append(summary, method);
      row.append(details);
    }
    group.append(row);
    rows.push({
      row,
      matchText: [metric.label, metric.id, metric.streamSuffix, metric.detail, metric.keywords, metric.explainer]
        .filter(Boolean).join(" ").toLowerCase(),
    });
  }
  list.append(group);
  rowsByGroup.push({ group, name, rows });
}

function filterOutputs() {
  const query = search.value.trim().toLowerCase();
  let total = 0;
  for (const { group, name, rows } of rowsByGroup) {
    const familyMatches = !family.value || family.value === name;
    let visible = 0;
    for (const { row, matchText } of rows) {
      row.hidden = !familyMatches || !matchText.includes(query);
      if (!row.hidden) visible++;
    }
    group.hidden = !visible;
    total += visible;
  }
  const message = total ? total + " of " + outputs.length + " outputs" : "No outputs match your search.";
  if (count.textContent !== message) count.textContent = message;
}
search.addEventListener("input", filterOutputs);
family.addEventListener("change", filterOutputs);
filterOutputs();

const pause = document.querySelector("#pause");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let paused = false;
function syncMotion() {
  pause.disabled = motion.matches;
  pause.setAttribute("aria-pressed", String(paused || motion.matches));
  document.documentElement.classList.toggle("previews-paused", paused || motion.matches);
}
pause.addEventListener("click", () => {
  paused = !paused;
  syncMotion();
});
document.addEventListener("visibilitychange", () => {
  document.documentElement.classList.toggle("page-hidden", document.hidden);
});
motion.addEventListener("change", syncMotion);
syncMotion();

// Native anchors supply keyboard focus and URL history. The sidebar follows reading position.
const links = [...document.querySelectorAll("nav a")];
const sections = links.map(link => document.querySelector(link.hash));
const navigation = document.querySelector("nav");
function fitNavigation() {
  const first = links[0].getBoundingClientRect();
  const last = links.at(-1).getBoundingClientRect();
  const root = document.documentElement;
  root.classList.toggle("nav-inline", last.bottom - first.top > innerHeight / 3 - 24);
  root.style.setProperty("--mobile-nav-height", navigation.offsetHeight + "px");
}
new ResizeObserver(fitNavigation).observe(navigation);
window.addEventListener("resize", fitNavigation, { passive: true });
let pending = false;
function showCurrentSection() {
  pending = false;
  const current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8
    ? sections.length - 1
    : Math.max(0, sections.findLastIndex(section => section.getBoundingClientRect().top <= 96));
  for (const [index, link] of links.entries()) {
    if (index === current) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("scroll", () => {
  if (!pending) {
    pending = true;
    requestAnimationFrame(showCurrentSection);
  }
}, { passive: true });

function revealFragment() {
  const id = location.hash.slice(1);
  if (!id.startsWith("metric-") && !id.startsWith("ref-") && id !== "breathing") return;
  const target = document.getElementById(id);
  if (!target) return;
  if (target.closest("[hidden]")) {
    search.value = "";
    family.value = "";
    filterOutputs();
  }
  target.scrollIntoView();
  target.focus({ preventScroll: true });
}
window.addEventListener("hashchange", revealFragment);
showCurrentSection();
revealFragment();

const labels = [...document.querySelectorAll(".brand span, nav a span, .download span:first-child, .catalog-controls label > span, #pause span, summary > span, .pipeline-copy :is(h4, li) > span")];
import("./pretext/layout.js").then(async ({ measureLineStats, measureNaturalWidth, prepareWithSegments }) => {
  await document.fonts.ready;
  const prepared = new Map();
  const boxes = new Map(labels.map(label => [label.parentElement, label]));
  const observer = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const label = boxes.get(target);
      const css = getComputedStyle(label);
      const parent = getComputedStyle(target);
      const sibling = target.matches(".brand, .download") ? target.querySelector(":scope > :not(span:first-child)") : null;
      const siblingWidth = sibling && sibling !== label ? sibling.getBoundingClientRect().width + (parseFloat(parent.columnGap) || 0) : 0;
      const width = Math.max(1, contentRect.width - siblingWidth);
      const font = css.fontStyle + " " + css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
      const spacing = parseFloat(css.letterSpacing) || 0;
      const key = label.textContent + "|" + font + "|" + spacing;
      if (prepared.get(label)?.key !== key) {
        prepared.set(label, { key, text: prepareWithSegments(label.textContent, font, { letterSpacing: spacing }) });
      }
      const text = prepared.get(label).text;
      const stats = measureLineStats(text, width);
      const fits = stats.lineCount === 1 && measureNaturalWidth(text) <= width + 0.5;
      target.dataset.textFit = fits ? "one-line" : "wrap";
    }
  });
  for (const box of boxes.keys()) observer.observe(box);
}).catch(() => {
  for (const label of labels) label.parentElement.dataset.textFit = "unavailable";
});
