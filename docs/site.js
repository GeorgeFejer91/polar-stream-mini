const directIds = new Set(["raw_ecg", "raw_acc", "heart_rate", "rr_interval"]);
const metrics = window.PolarMetricCatalog.filter(({ id }) => !directIds.has(id));
const catalog = document.querySelector("#metric-list");
const search = document.querySelector("#search");
const family = document.querySelector("#family");
const count = document.querySelector("#metric-count");

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const groups = Map.groupBy(metrics, ({ category }) => category === "Raw signals" ? "Motion" : category);
for (const name of groups.keys()) family.add(new Option(name, name));

function render() {
  const query = search.value.trim().toLowerCase();
  const rows = document.createDocumentFragment();
  let total = 0;

  for (const [name, items] of groups) {
    if (family.value && name !== family.value) continue;
    const matches = items.filter(metric => [metric.label, metric.id, metric.streamSuffix, metric.detail, metric.keywords, metric.explainer]
      .some(text => text.toLowerCase().includes(query)));
    if (!matches.length) continue;

    const group = element("div", "", "metric-group");
    group.append(element("h3", name));
    for (const metric of matches) {
      const row = element("article", "", "metric");
      row.id = `metric-${metric.id}`;
      const metadata = element("p", "", "metric-meta");
      metadata.append(element("code", `Polar_${metric.streamSuffix}`), ` · ${metric.unit}`);
      const more = element("details");
      const method = element("p");
      method.append(element("code", metric.formula));
      const references = element("ul");
      for (const source of metric.sources) {
        const item = element("li");
        const link = element("a", source.label);
        link.href = source.url;
        item.append(link);
        references.append(item);
      }
      more.append(element("summary", "Formula and sources"), method, element("p", `Evidence: ${metric.evidence}`), references);
      row.append(element("h4", metric.label), metadata, element("p", metric.explainer), more);
      group.append(row);
    }
    total += matches.length;
    rows.append(group);
  }

  catalog.replaceChildren(rows);
  count.textContent = total ? `${total} of ${metrics.length} calculated variables` : "No metrics match your search.";
}

search.addEventListener("input", render);
family.addEventListener("change", render);
render();

// Anchors keep native keyboard, URL and scrolling behavior.
const links = [...document.querySelectorAll("nav a")];
const sections = links.map(link => document.querySelector(link.hash));
let pending = false;
function showCurrentSection() {
  pending = false;
  const current = sections.findLastIndex(section => section.getBoundingClientRect().top <= 96);
  for (const [index, link] of links.entries()) {
    if (index === Math.max(current, 0)) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

window.addEventListener("scroll", () => {
  if (!pending) {
    pending = true;
    requestAnimationFrame(showCurrentSection);
  }
}, { passive: true });
showCurrentSection();
if (location.hash.startsWith("#metric-")) {
  document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
}

// Let the download control grow to the full column whenever its label needs to wrap.
const download = document.querySelector(".download");
import("./pretext/layout.js").then(async ({ measureNaturalWidth, prepareWithSegments }) => {
  await document.fonts.ready;
  const label = download.firstElementChild;
  new ResizeObserver(() => {
    const style = getComputedStyle(download);
    const font = getComputedStyle(label);
    const available = download.parentElement.clientWidth - parseFloat(style.paddingLeft)
      - parseFloat(style.paddingRight) - parseFloat(style.columnGap) - download.lastElementChild.clientWidth;
    const prepared = prepareWithSegments(label.textContent, `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`);
    download.dataset.textFit = measureNaturalWidth(prepared) + 1 <= available ? "one-line" : "wrap";
  }).observe(download.parentElement);
}).catch(() => {
  download.dataset.textFit = "unavailable";
});
