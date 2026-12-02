import { makePreview } from "./previews.js?v=recorded-polar";
import { metricReferences, references } from "./references.js?v=h10-references-acc";

const outputs = [...window.PolarMetricCatalog, {
  id: "signal_status", label: "Link events", plotLabel: "signal_state", streamSuffix: "Link", unit: "code", category: "Recording",
  explainer: "The signal_state variable records 1 for Bluetooth signal lost and 2 for restored. The app keeps its outlets available during an unexpected disconnect, leaving sensor gaps in the recording.",
}, {
  id: "all_in_one", label: "All-in-one", plotLabel: "event_kind", streamSuffix: "AllInOne", unit: "code", category: "Recording",
  explainer: "An optional sparse outlet carries all raw channels, selected metrics, and an event_kind column. The replay shows representative points from recorded ECG and ACC packets and the calculated HR/RR and metric updates. Codes are 1 for ECG, 2 for ACC, 3 for HR/RR, and 10 for calculated metrics. The live outlet also uses 20 for link lost and 21 for restored.",
  formula: "Raw columns: raw_ecg_uv, acc_x_mg, acc_y_mg, acc_z_mg, heart_rate_bpm, rr_interval_ms. Unused columns in each row are NaN. The combined outlet advances overlapping timestamps by one microsecond to preserve row order.",
}];

const search = document.querySelector("#search");
const ecgFilter = document.querySelector("#filter-ecg");
const accFilter = document.querySelector("#filter-acc");
const ecgMetric = document.querySelector("#ecg-metric");
const count = document.querySelector("#metric-count");
const list = document.querySelector("#metric-list");
const nativeLabel = "Native Polar H10 stream";
const nativeHeading = nativeLabel + "s";
const nativeFilters = new Map([
  ["raw_ecg", ecgFilter], ["raw_acc", accFilter], ["heart_rate", ecgFilter], ["rr_interval", ecgFilter],
]);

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
    item.append(entry.title + (entry.title.endsWith("?") ? " " : ". "), entry.issue.startsWith(" (pp.") ? "In " : "", element("cite", entry.work), entry.issue + ". ");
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
  if (nativeFilters.has(metric.id)) return nativeHeading;
  if (metric.category === "Breathing") return metric.unit === "class" ? "Breath phase" : "Chest waveforms";
  return metric.category;
}

const groups = new Map();
for (const metric of outputs) {
  const name = groupName(metric);
  if (!groups.has(name)) groups.set(name, []);
  groups.get(name).push(metric);
}
const families = [
  { id: "native", title: nativeHeading, groups: [nativeHeading] },
  {
    id: "ecg", title: "ECG outputs", filter: ecgFilter,
    groups: ["ECG features", "Heart rate", "HRV & relaxation", "Coherence", "Excitation (experimental)"],
  },
  { id: "acc", title: "ACC outputs", filter: accFilter, groups: ["Chest waveforms", "Breath phase"] },
  { id: "recording", title: "Recording", groups: ["Recording"] },
];

function makeMetricRow(metric, familyFilter) {
  const nativeFilter = nativeFilters.get(metric.id);
  const row = element("article", "", "metric");
  row.id = "metric-" + metric.id;
  row.tabIndex = -1;
  row.setAttribute("aria-labelledby", "title-" + metric.id);
  const body = element("div", "", "metric-body stretch");
  const copy = element("div", "", "metric-copy");
  const header = element(familyFilter ? "h5" : "h4", metric.label);
  header.id = "title-" + metric.id;
  const metadata = element("p", "", "metric-meta");
  const unit = metric.id === "all_in_one" ? "mixed units" : metric.unit;
  metadata.append(element("code", "Polar_" + metric.streamSuffix), " · " + unit);
  if (nativeFilter) metadata.append(" · " + nativeLabel);
  if (nativeFilter || metric.id === "signal_status") metadata.append(" · Default");
  const description = element("p", metric.explainer, "metric-description");
  if (metric.id === "raw_ecg") description.textContent = "Single-channel electrical potential in µV. The H10 recorded these samples at 130 Hz.";
  if (metric.id === "raw_acc") description.textContent = "Three sensor axes in milli-g. The live app requests 200 Hz. The ResPyra replay uses the original 100 Hz recording.";
  if (metric.id === "heart_rate" || metric.id === "rr_interval") {
    description.append(" This replay estimates the value from detected peaks in the recorded ECG.");
  }
  if (metric.id === "adr_pca_waveform") description.append(" The outlet bundles PCA quality and validity.");
  description.append(citations(element("span"), metricReferences(metric)));
  if (metric.id === "adr_axis_difference_magnitude") {
    const source = element("a", "Lyn Phan’s GitHub repository");
    source.href = references.get("phan").url;
    source.target = "_blank";
    source.rel = "noopener";
    description.append(" ", source);
  }
  copy.append(header, metadata, description);
  body.append(copy, makePreview(metric));
  row.append(body);
  if (metric.formula && !nativeFilter) {
    const details = element("details", "", "metric-details");
    const summary = element("summary");
    summary.append(element("span", metric.id === "all_in_one" ? "Channel and timestamp details" : "Formula"));
    const method = element("p");
    if (metric.id === "all_in_one") method.textContent = metric.formula;
    else method.append(element("code", metric.formula));
    details.append(summary, method);
    row.append(details);
  }
  return {
    row, metric, filter: nativeFilter ?? familyFilter,
    matchText: [metric.label, metric.id, metric.streamSuffix, metric.detail, metric.keywords, metric.explainer, nativeFilter && nativeLabel]
      .filter(Boolean).join(" ").toLowerCase(),
  };
}

for (const family of families) {
  const section = element("section", "", "metric-family metric-family--" + family.id);
  const heading = element("h3", family.title);
  heading.id = family.id + "-outputs-title";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  family.section = section;
  family.entries = [];

  for (const name of family.groups) {
    const metrics = groups.get(name);
    if (!metrics?.length) continue;
    const group = element("div", "", "metric-group");
    if (name === "Chest waveforms") group.id = "breathing";
    if (family.filter) group.append(element("h4", name));
    const rows = metrics.map(metric => makeMetricRow(metric, family.filter));
    group.append(...rows.map(({ row }) => row));
    section.append(group);
    family.entries.push({ group, rows });

    const ecgRows = rows.filter(({ filter }) => filter === ecgFilter);
    if (ecgRows.length) {
      const options = element("optgroup");
      options.label = name;
      for (const { metric: { id, label } } of ecgRows) {
        options.append(new Option(id === "excitometer" ? "Excitometer" : label, id));
      }
      ecgMetric.append(options);
    }
  }
  list.append(section);
}

function filterOutputs() {
  const query = search.value.trim().toLowerCase();
  const showAll = !ecgFilter.checked && !accFilter.checked;
  ecgMetric.labels[0].hidden = accFilter.checked && !ecgFilter.checked;
  let total = 0;
  for (const { section, entries } of families) {
    let familyTotal = 0;
    for (const { group, rows } of entries) {
      let groupTotal = 0;
      for (const { row, metric, filter, matchText } of rows) {
        const picked = filter === ecgFilter ? ecgMetric.value : "";
        row.hidden = !(showAll || filter?.checked) || (picked !== "" && metric.id !== picked) || !matchText.includes(query);
        if (!row.hidden) groupTotal++;
      }
      group.hidden = groupTotal === 0;
      familyTotal += groupTotal;
    }
    section.hidden = familyTotal === 0;
    total += familyTotal;
  }
  const message = total ? total + " of " + outputs.length + " outputs" : "No outputs match the current filters.";
  if (count.textContent !== message) count.textContent = message;
}
search.addEventListener("input", filterOutputs);
ecgFilter.addEventListener("change", () => {
  if (!ecgFilter.checked) ecgMetric.value = "";
  filterOutputs();
});
accFilter.addEventListener("change", filterOutputs);
ecgMetric.addEventListener("change", () => {
  if (ecgMetric.value) ecgFilter.checked = true;
  filterOutputs();
});
filterOutputs();
document.querySelector(".catalog-controls").hidden = false;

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
  root.classList.toggle("nav-docked", last.bottom - first.top <= innerHeight / 3 - 24);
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
    ecgFilter.checked = false;
    accFilter.checked = false;
    ecgMetric.value = "";
    filterOutputs();
  }
  target.scrollIntoView();
  target.focus({ preventScroll: true });
}
window.addEventListener("hashchange", revealFragment);
showCurrentSection();
revealFragment();

const labels = [...document.querySelectorAll(".brand span, nav a span, :is(.download, .sidebar-resource) > span:first-child, .catalog-controls label > span, #pause span, summary > span, .pipeline-copy :is(h4, li, p) > span, .reference-link > span")];
import("./pretext/layout.js").then(async ({ measureLineStats, measureNaturalWidth, prepareWithSegments }) => {
  await document.fonts.ready;
  const prepared = new Map();
  const boxes = new Map(labels.map(label => [label.parentElement, label]));
  const observer = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const label = boxes.get(target);
      const css = getComputedStyle(label);
      const parent = getComputedStyle(target);
      const sibling = target.matches(".brand, .download, .sidebar-resource, .signal-choice") ? target.querySelector(":scope > :not(span:first-child)") : null;
      const siblingWidth = sibling && sibling !== label ? sibling.getBoundingClientRect().width + (parseFloat(parent.columnGap) || 0) : 0;
      const width = Math.max(1, target.matches(".reference-link") ? label.clientWidth : contentRect.width - siblingWidth);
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
