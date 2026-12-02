import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const base = process.argv[2] ?? pathToFileURL(process.cwd() + "/docs/index.html").href;
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  args: ["--allow-file-access-from-files"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => errors.push(request.url()));
  await page.goto(base);
  await page.locator(".download[data-text-fit]").waitFor();
  assert.notEqual(await page.locator(".download").getAttribute("data-text-fit"), "unavailable");

  const sidebar = page.locator(".sidebar");
  const download = sidebar.getByRole("link", { name: "Download for Windows" });
  assert.equal(await download.count(), 1, "The Windows installer link belongs in the sidebar");
  assert.equal(await sidebar.locator("#setup").count(), 1, "Quick start belongs in the sidebar");
  assert.equal(await sidebar.getByRole("link", { name: /LabRecorder/ }).count(), 1);
  const distanceFromSidebarFoot = await download.evaluate(node => {
    const bottomPadding = parseFloat(getComputedStyle(node.closest(".sidebar")).paddingBlockEnd);
    return innerHeight - bottomPadding - node.parentElement.getBoundingClientRect().bottom;
  });
  assert.ok(Math.abs(distanceFromSidebarFoot) <= 1, "The download group sits at the bottom of the desktop sidebar");
  await page.locator(".download[data-text-fit]").waitFor();
  assert.notEqual(await page.locator(".download").getAttribute("data-text-fit"), "unavailable");

  const expected = await page.evaluate(() => window.PolarMetricCatalog.map(metric => "metric-" + metric.id));
  const accOutputs = expected.filter(id => id.startsWith("metric-adr_") || id === "metric-acc_magnitude");
  assert.deepEqual(accOutputs, [
    "metric-adr_pca_waveform",
    "metric-adr_moving_average_phase",
    "metric-adr_axis_difference_magnitude",
    "metric-adr_pca_phase",
  ]);
  expected.push("metric-signal_status", "metric-all_in_one");
  const coverage = await page.locator(".metric").evaluateAll(rows => rows.map(row => ({
    id: row.id,
    plots: row.querySelectorAll("svg[role=img]").length,
    description: row.querySelector(".metric-description").textContent,
    citations: [...row.querySelectorAll(".citations a")].map(link => link.hash),
  })));
  assert.deepEqual(coverage.map(row => row.id).sort(), expected.sort());
  for (const row of coverage) {
    const plots = row.id === "metric-raw_acc" ? 3 : Number(row.id !== "metric-signal_status");
    assert.equal(row.plots, plots, row.id);
    assert.ok(row.description.length > 35 && row.citations.length, row.id);
  }
  const citations = await page.locator(".citations a").evaluateAll(links =>
    [...new Set(links.map(link => link.hash.slice(1)))].sort());
  const references = await page.locator(".bibliography li").evaluateAll(entries =>
    entries.map(entry => ({ id: entry.id, href: entry.querySelector("a")?.href })));
  assert.deepEqual(references.map(reference => reference.id).sort(), citations);
  assert.ok(references.every(reference => reference.href?.startsWith("https://")));
  assert.deepEqual(await page.locator("main > section").evaluateAll(sections => sections.map(section => section.id)),
    ["overview", "metrics", "acc-breathing", "references"]);
  assert.deepEqual(await page.getByRole("navigation", { name: "On this page" }).getByRole("link").allTextContents(),
    ["In a nutshell", "Outputs", "Breathing Playground", "References"]);
  assert.equal(await page.locator(".brand img").getAttribute("src"), "polar.svg");

  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "smooth");
  assert.equal(await page.locator(".sidebar").evaluate(node => getComputedStyle(node).position), "sticky");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Skip to content");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "overview");
  await page.getByRole("link", { name: "References", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => location.hash === "#references" && document.activeElement.id === "references");
  await page.waitForFunction(() => document.querySelector("nav [aria-current]").hash === "#references");
  await page.getByRole("link", { name: "In a nutshell", exact: true }).click();
  await page.waitForFunction(() => location.hash === "#overview" && document.activeElement.id === "overview");
  await page.evaluate(() => { location.hash = "#how-it-works"; });
  await page.waitForFunction(() => document.activeElement.id === "how-it-works"
    && document.querySelector("nav [aria-current]").hash === "#overview");
  const overview = page.locator("#overview");
  const flow = overview.getByRole("figure", { name: "From H10 to LSL" });
  assert.deepEqual(await flow.getByRole("heading").allTextContents(),
    ["Polar H10", "Bluetooth LE", "Rust + Tauri", "LSL streams"]);
  assert.equal(await flow.locator(".pipeline-streams").count(), 1, "the flow depicts the outgoing LSL streams");
  assert.equal(await flow.locator(".pipeline-explainer").count(), 4);
  await flow.locator(".pipeline-copy [data-text-fit]").last().waitFor();
  assert.equal(await flow.locator(".pipeline-copy [data-text-fit=unavailable]").count(), 0);
  const github = overview.getByRole("group", { name: "GitHub references" }).getByRole("link");
  assert.equal(await github.count(), 4);
  assert.ok(await github.evaluateAll(links => links.every(link =>
    link.hostname === "github.com" && link.target === "_blank" && link.relList.contains("noopener"))));
  await overview.locator(".reference-link[data-text-fit]").last().waitFor();
  assert.equal(await overview.locator(".reference-link[data-text-fit=unavailable]").count(), 0);
  const h10 = overview.getByRole("img", { name: /Polar H10.*Bluetooth.*beats per minute/ });
  assert.equal(await h10.count(), 1, "the overview includes the H10 transfer illustration");
  await h10.scrollIntoViewIfNeeded();
  const h10Svg = await h10.elementHandle();
  await page.waitForFunction(svg => svg.getAnimations({ subtree: true }).some(animation => animation.playState === "running"), h10Svg);
  const breathing = overview.getByRole("img", { name: /Polar H10.*recorded accelerometer/ });
  assert.equal(await breathing.count(), 1, "the overview includes the H10 breathing animation");
  assert.equal(await h10.locator(".h10-heart").count(), 1, "a heart appears above the ECG strap");
  assert.equal(await breathing.locator(".h10-lungs").count(), 1, "lungs appear above the ACC strap");
  assert.equal(await breathing.locator(".h10-acc-readout").count(), 3, "the ACC display shows three numeric values");
  assert.equal(await breathing.locator(".h10-breath-wave").count(), 1, "the derived breathing waveform has its own display");
  for (const axis of ["X", "Y", "Z"]) {
    assert.equal(await breathing.locator(`[data-axis="${axis}"]`).count(), 2, `${axis} appears on both the pod and the ACC display`);
  }
  const breathingSvg = await breathing.elementHandle();
  const gap = await page.evaluate(([ecg, acc]) => acc.getBoundingClientRect().top - ecg.getBoundingClientRect().bottom, [h10Svg, breathingSvg]);
  assert.ok(Math.abs(gap) < 1, "the ACC illustration sits directly below the ECG illustration");
  const breathingBox = await breathing.boundingBox();
  assert.ok((await flow.boundingBox()).y >= breathingBox.y + breathingBox.height, "the flowchart follows both signal illustrations");
  await breathing.scrollIntoViewIfNeeded();
  await page.waitForFunction(svg => svg.getAnimations({ subtree: true }).some(animation => animation.playState === "running"), breathingSvg);
  const firstReadings = await breathing.locator(".h10-acc-readout").allTextContents();
  await page.waitForFunction(([svg, previous]) => [...svg.querySelectorAll(".h10-acc-readout")].some(
    (node, axis) => /^-?\d+$/.test(node.textContent) && node.textContent !== previous[axis]
  ), [breathingSvg, firstReadings]);
  const [heart, lungs] = await page.evaluate(async ([ecg, acc]) => {
    const { default: traces } = await import(new URL("output-previews.js?v=recorded-polar", document.baseURI));
    async function poses(scene, selector, times) {
      const organ = scene.querySelector(selector);
      const animation = scene.getAnimations({ subtree: true })[0];
      const previousTime = animation.currentTime;
      animation.playbackRate = 0;
      const boxes = [];
      for (const time of times) {
        animation.currentTime = time;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const { x, y, width, height } = organ.getBoundingClientRect();
        boxes.push({ centerX: x + width / 2, centerY: y + height / 2, width });
      }
      animation.currentTime = previousTime;
      animation.playbackRate = 1;
      return boxes;
    }
    const peak = traces.heart_rate.samples[0][0] * 1000;
    const waveform = traces.adr_pca_waveform.samples.filter(([time]) => time < 10);
    const extent = waveform.toSorted((a, b) => a[1] - b[1]);
    return [
      await poses(ecg, ".h10-heart", [peak + 200, peak + 5]),
      await poses(acc, ".h10-lungs", [extent[0][0] * 1000, extent.at(-1)[0] * 1000]),
    ];
  }, [h10Svg, breathingSvg]);
  for (const [rest, peak] of [heart, lungs]) {
    assert.ok(peak.width > rest.width, "the organ expands");
    assert.ok(Math.hypot(rest.centerX - peak.centerX, rest.centerY - peak.centerY) < 0.6,
      "the organ stays centered as it expands");
  }
  assert.ok(Math.abs(lungs[0].width / lungs[1].width - 0.77) < 0.02, "the lungs use Pulsraum's scale range");
  const pause = page.getByRole("button", { name: "Pause previews" });
  await pause.evaluate(button => button.click());
  for (const illustration of [h10, breathing]) {
    assert.deepEqual(await illustration.evaluate(el => el.getAnimations({ subtree: true }).map(animation => animation.playState)), ["paused"]);
  }
  await pause.evaluate(button => button.click());
  await page.getByRole("link", { name: "Breathing Playground", exact: true }).click();
  await page.waitForFunction(() => location.hash === "#acc-breathing" && document.activeElement.id === "acc-breathing");
  const playground = page.locator("main > #acc-breathing");
  assert.equal(await playground.getByRole("button", { name: "Try simulation" }).count(), 1,
    "The main page contains the simulation control");
  assert.equal(await playground.locator("iframe").count(), 0, "The playground is part of the guide document");
  await page.getByRole("link", { name: "Outputs", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("nav [aria-current]").hash === "#metrics");

  const ecg = page.locator("#metric-raw_ecg .trace-track");
  await page.locator("#metric-raw_ecg .signal").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#metric-raw_ecg .trace-track")).animationPlayState === "running");
  const firstTransform = await ecg.evaluate(node => getComputedStyle(node).transform);
  await page.waitForFunction(previous => getComputedStyle(document.querySelector("#metric-raw_ecg .trace-track")).transform !== previous, firstTransform);
  assert.equal(await page.locator("#metric-signal_status .signal").count(), 0);
  assert.match(await page.locator("#metric-signal_status").textContent(), /Link events were not recorded/);
  assert.equal(await page.getByRole("img", { name: /Recorded Polar H10 ECG/ }).count(), 1);
  assert.equal(await page.getByRole("img", { name: /ECG-derived replay.*Heart rate/ }).count(), 1);
  assert.equal(await page.locator("#metric-all_in_one .signal").getAttribute("data-mode"), "events");
  assert.equal(await page.locator("#metric-adr_pca_waveform .signal").getAttribute("data-mode"), "line");
  assert.equal(await page.locator("#metric-adr_axis_difference_magnitude .signal").getAttribute("data-mode"), "line");
  assert.equal(await page.locator("#metric-adr_moving_average_phase .signal").getAttribute("data-mode"), "step");
  assert.equal(await page.locator("#metric-adr_pca_phase .signal").getAttribute("data-mode"), "step");
  assert.match(await page.locator("#metric-adr_moving_average_phase figcaption").textContent(), /-2 to 1 class/);
  assert.match(await page.locator("#metric-adr_pca_phase figcaption").textContent(), /-1 to 1 class/);
  assert.equal(await page.locator("#metric-heart_rate .signal").getAttribute("data-mode"), "step");
  await pause.focus();
  await page.keyboard.press("Space");
  assert.equal(await pause.getAttribute("aria-pressed"), "true");
  assert.equal(await ecg.evaluate(node => getComputedStyle(node).animationPlayState), "paused");
  await page.keyboard.press("Space");
  assert.equal(await pause.getAttribute("aria-pressed"), "false");

  const search = page.getByRole("searchbox", { name: "Find an output" });
  const ecgFilter = page.getByRole("checkbox", { name: "ECG", exact: true });
  const accFilter = page.getByRole("checkbox", { name: "ACC", exact: true });
  const ecgMetric = page.getByLabel("ECG metric");
  const outputHeadings = page.locator("#metric-list h3:visible");
  const visibleOutputs = page.locator("#metric-list .metric:visible");
  const nativeHeading = "Native Polar H10 streams";
  const nativeIds = ["metric-raw_ecg", "metric-raw_acc", "metric-heart_rate", "metric-rr_interval"];
  assert.deepEqual(await outputHeadings.allTextContents(), [nativeHeading, "ECG outputs", "ACC outputs", "Recording"]);
  assert.deepEqual(coverage.slice(0, nativeIds.length).map(row => row.id), nativeIds);
  assert.deepEqual(await page.locator(".metric-meta").filter({ hasText: "Native Polar H10 stream" })
    .evaluateAll(metadata => metadata.map(node => node.closest("article").id)), nativeIds);
  await search.fill("native polar h10 stream");
  assert.deepEqual(await visibleOutputs.evaluateAll(rows => rows.map(row => row.id)), nativeIds);
  await search.clear();
  await ecgFilter.focus();
  const ecgBox = page.locator('label[for="filter-ecg"]');
  const accBox = page.locator('label[for="filter-acc"]');
  assert.equal(await ecgBox.evaluate(node => getComputedStyle(node).outlineStyle), "solid");
  await page.keyboard.press("Space");
  assert.equal(await ecgFilter.isChecked(), true);
  assert.deepEqual(await outputHeadings.allTextContents(), [nativeHeading, "ECG outputs"]);
  assert.deepEqual(await visibleOutputs.evaluateAll(rows => rows.slice(0, 3).map(row => row.id)),
    ["metric-raw_ecg", "metric-heart_rate", "metric-rr_interval"]);
  assert.equal(await page.locator("#metric-raw_acc").isVisible(), false);
  assert.equal(await page.locator("#metric-rmssd").isVisible(), true);
  assert.equal(await page.locator("#metric-adr_pca_waveform").isVisible(), false);
  await ecgMetric.selectOption("rr_interval");
  assert.deepEqual(await visibleOutputs.evaluateAll(rows => rows.map(row => row.id)), ["metric-rr_interval"]);
  await ecgMetric.selectOption({ label: "Excitometer" });
  assert.deepEqual(await visibleOutputs.evaluateAll(rows => rows.map(row => row.id)), ["metric-excitometer"]);
  await accFilter.check();
  assert.deepEqual(await outputHeadings.allTextContents(), [nativeHeading, "ECG outputs", "ACC outputs"]);
  assert.equal(await visibleOutputs.first().getAttribute("id"), "metric-raw_acc");
  assert.equal(await page.locator("#metric-excitometer").isVisible(), true);
  assert.equal(await page.locator("#metric-rmssd").isVisible(), false);
  assert.equal(await page.locator("#metric-adr_pca_waveform").isVisible(), true);
  await ecgFilter.uncheck();
  assert.deepEqual(await outputHeadings.allTextContents(), [nativeHeading, "ACC outputs"]);
  assert.equal(await ecgMetric.isVisible(), false);
  assert.equal(await page.locator("#metric-raw_acc").isVisible(), true);
  assert.equal(await page.locator("#metric-signal_status").isVisible(), false);
  await page.evaluate(() => { location.hash = "metric-excitometer"; });
  await page.waitForFunction(() => document.activeElement.id === "metric-excitometer");
  assert.equal(await accFilter.isChecked(), false);
  assert.equal(await ecgMetric.inputValue(), "");
  assert.equal(await visibleOutputs.count(), coverage.length);
  await ecgMetric.selectOption("rmssd");
  assert.equal(await ecgFilter.isChecked(), true);
  assert.deepEqual(await visibleOutputs.evaluateAll(rows => rows.map(row => row.id)), ["metric-rmssd"]);
  await ecgFilter.uncheck();

  await search.fill("rmssd");
  assert.equal(await page.locator("#metric-rmssd").isVisible(), true);
  assert.equal(await page.locator("#metric-adr_pca_waveform").isVisible(), false);
  await page.locator("#metric-rmssd summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#metric-rmssd details").evaluate(details => details.open), true);
  const citation = page.locator("#metric-rmssd .citations a").first();
  await citation.click();
  await page.waitForFunction(() => location.hash.startsWith("#ref-") && document.activeElement.id === location.hash.slice(1));
  await search.fill("not a metric");
  assert.match(await page.locator("#metric-count").textContent(), /No outputs match/);
  await search.clear();
  await accFilter.check();
  assert.deepEqual(await page.locator("#breathing > h4").allTextContents(), ["Chest waveforms"]);
  assert.deepEqual(await page.locator("#breathing .metric h5").allTextContents(), ["Chest Motion", "Phan axis-difference waveform"]);
  const phanLink = page.locator("#metric-adr_axis_difference_magnitude").getByRole("link", { name: "Lyn Phan’s GitHub repository" });
  assert.equal(await phanLink.getAttribute("href"), "https://github.com/lynphan/Mobile-Phone-Breathing-Detection");
  assert.deepEqual(await page.locator(".metric-family--acc .metric-group").last().locator("h5").allTextContents(), ["Flowborne-style phase", "PCA phase"]);
  await accFilter.uncheck();
  assert.ok(await page.getByRole("link", { name: "Download for Windows" }).getAttribute("href")
    .then(href => href.includes("polar-stream-mini/releases/download/") && href.endsWith("_x64-setup.exe")));

  for (const [width, height] of [[1440, 900], [1440, 420], [1024, 700], [830, 620], [390, 844], [844, 390], [320, 480]]) {
    await page.setViewportSize({ width, height });
    await assertPageFit(page, String(width) + "×" + height);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  const spacing = await page.locator("#metric-raw_ecg .metric-body").evaluate(body => {
    const box = body.getBoundingClientRect();
    const [text, chart] = [...body.children].map(child => child.getBoundingClientRect());
    return [text.left - box.left, chart.left - text.right, box.right - chart.right,
      (text.top + text.bottom - chart.top - chart.bottom) / 2];
  });
  assert.ok(Math.max(...spacing.slice(0, 3)) - Math.min(...spacing.slice(0, 3)) <= 2, spacing);
  assert.ok(Math.abs(spacing[3]) <= 2, spacing);

  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "auto");
  assert.equal(await ecg.evaluate(node => getComputedStyle(node).animationName), "none");
  assert.equal(await pause.isDisabled(), true);
  await h10.scrollIntoViewIfNeeded();
  assert.equal(await h10.evaluate(svg => svg.getAnimations({ subtree: true }).length), 0);
  await breathing.scrollIntoViewIfNeeded();
  assert.equal(await breathing.evaluate(svg => svg.getAnimations({ subtree: true }).length), 0);

  if (process.env.POLAR_DOCS_SCREENSHOT) {
    await fs.mkdir("target/ui-qa", { recursive: true });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: "target/ui-qa/polar-pages.png" });
    await page.locator("#metric-raw_ecg").evaluate(node => node.scrollIntoView());
    await page.screenshot({ path: "target/ui-qa/polar-traces-desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#metric-raw_ecg").evaluate(node => node.scrollIntoView());
    await page.screenshot({ path: "target/ui-qa/polar-traces-mobile.png" });
  }

  await page.setViewportSize({ width: 320, height: 780 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector("nav")).position === "fixed");
  await page.addStyleTag({ content: "html {font-size:200%} * {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p {margin-bottom:2em !important}" });
  await assertPageFit(page, "320 px, 200% text and WCAG text spacing");
  await page.waitForFunction(() => getComputedStyle(document.querySelector("nav")).position === "static");
  const staticPhone = await browser.newPage({ viewport: { width: 320, height: 780 }, javaScriptEnabled: false });
  await staticPhone.goto(base);
  await staticPhone.locator("html").evaluate(root => { root.style.fontSize = "200%"; });
  assert.equal(await staticPhone.locator(".catalog-controls").isVisible(), false);
  assert.equal(await staticPhone.getByRole("link", { name: "Rust metric catalog" }).isVisible(), true);
  assert.equal(await staticPhone.locator(".sidebar nav").evaluate(node => getComputedStyle(node).position), "static",
    "Without JavaScript the navigation stays in flow and clears the download box");
  await staticPhone.close();
  const touchPhone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await touchPhone.goto(base);
  await touchPhone.locator('label[for="filter-acc"]').tap();
  assert.deepEqual(await touchPhone.locator("#metric-list h3:visible").allTextContents(), [nativeHeading, "ACC outputs"]);
  await touchPhone.close();
  assert.deepEqual(errors, []);
  await validateDesktopPreview(base);
  await validatePlayground(base);
  console.log("PASS: four sections, the H10-to-LSL flowchart, " + coverage.length + " outputs, " + references.length
    + " bibliography entries, SVG playback, keyboard, reduced motion, responsive text fit, interactive desktop preview, and ACC playground");
} finally {
  await browser.close();
}

async function assertPageFit(page, specimen) {
  const overflows = await page.evaluate(() => {
    const bad = [...document.querySelectorAll(".pipeline, .pipeline-copy, .reference-link, .metric-body, .metric-copy, .metric-charts, .sidebar-download, .sidebar-download a, .signal, .catalog-controls, .signal-choice, .breathing-playground :is(.stage, .plot-panel, .settings, .control, button)")]
      .filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 2)
      .map(node => node.id || node.className);
    if (document.documentElement.scrollWidth > window.innerWidth) bad.push("page");
    return bad;
  });
  assert.deepEqual(overflows, [], "Unexpected overflow at " + specimen);
}

async function validateDesktopPreview(url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => errors.push(request.url()));
  try {
    await page.goto(url);
    const frame = page.frameLocator('iframe[title="Polar Stream Mini Mock"]');
    const handle = frame.getByRole("group", { name: "Move preview window" });
    assert.equal(await page.getByRole("combobox", { name: "Move preview window" }).count(), 0);
    const samples = frame.locator("#sample-status");
    await samples.filter({ hasText: /[1-9]\d* ECG/ }).waitFor({ timeout: 5000 });
    await frame.locator("#mini-node").focus();
    await page.keyboard.press("Tab");
    assert.ok(await handle.evaluate(node => node === document.activeElement), "the drag handle is reachable by Tab");
    await frame.getByRole("button", { name: "Stop mock" }).click();
    assert.equal(await samples.textContent(), "0");
    assert.equal(await frame.locator("#lsl-status").textContent(), "Off");
    await frame.getByLabel("Stream name").fill("Preview test");
    await frame.getByRole("button", { name: "Start mock" }).click();
    await samples.filter({ hasText: /[1-9]\d* ECG/ }).waitFor();

    await frame.getByRole("button", { name: /Add more metrics/ }).click();
    const metrics = frame.getByRole("dialog");
    const chestMotion = metrics.locator('input[value="adr_pca_waveform"]');
    assert.equal(await chestMotion.isChecked(), false);
    assert.equal(await metrics.locator('input[value^="adr_"]').count(), 4);
    assert.equal(await metrics.locator('input[value="adr_moving_average_phase"]').isChecked(), false);
    await metrics.locator('input[value="rmssd"]').check();
    await page.keyboard.press("Escape");
    assert.equal(await metrics.isVisible(), false);
    assert.equal(await frame.locator("#signal-list").getByText("RMSSD", { exact: true }).isVisible(), true);
    await frame.getByRole("checkbox", { name: "All-in-one" }).check();
    await frame.locator("#lsl-status").filter({ hasText: /Publishing 7 LSL streams/ }).waitFor();
    await frame.getByRole("button", { name: "Toggle theme" }).click();
    assert.equal(await frame.locator("html").getAttribute("data-theme"), "dark");
    assert.equal(await page.locator('iframe[title="Polar Stream Mini Mock"]')
      .evaluate(node => getComputedStyle(node).colorScheme), "dark");

    const heading = page.getByRole("heading", { name: "Polar Stream Mini", exact: true });
    const title = await handle.boundingBox();
    const headingBox = await heading.boundingBox();
    await page.mouse.move(title.x + 10, title.y + 10);
    await page.mouse.down();
    await page.mouse.move(headingBox.x + 20, headingBox.y + 12, { steps: 12 });
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector("#title").hasAttribute("data-preview-avoid"));
    const moved = await handle.boundingBox();
    assert.ok(moved.x < title.x - 100, "the window follows a title-bar drag");
    assert.equal(await frame.getByLabel("Stream name").inputValue(), "Preview test");
    await handle.press("Home");
    await page.waitForFunction(() => !document.querySelector("#title").hasAttribute("data-preview-avoid"));
    assert.ok(Math.abs((await handle.boundingBox()).x - title.x) < 2);

    await page.setViewportSize({ width: 1440, height: 1100 });
    const pipeline = page.getByRole("heading", { name: "From H10 to LSL", exact: true });
    const textStart = () => pipeline.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().left;
    });
    const originalTextX = await textStart();
    const pipelineBox = await pipeline.boundingBox();
    const textRight = await pipeline.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().right;
    });
    const dockedBox = await page.locator(".preview-window").boundingBox();
    await page.mouse.move(title.x + 10, title.y + 10);
    await page.mouse.down();
    await page.mouse.move(pipelineBox.x + 16, pipelineBox.y + 15, { steps: 12 });
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector("#pipeline-title").dataset.previewAvoid === "wrap");
    const floating = page.locator(".preview-window.is-floating");
    const floatedBox = await floating.boundingBox();
    assert.ok(await textStart() > floatedBox.x + floatedBox.width, "the heading reflows beside the window");
    const floatedTitle = await handle.boundingBox();
    const grabX = floatedTitle.x + 10;
    const grabY = floatedTitle.y + 10;
    const edgeX = textRight + 8 + grabX - floatedBox.x;
    await page.mouse.move(grabX, grabY);
    await page.mouse.down();
    const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.mouse.move(edgeX - 60, grabY);
    await paint();
    const stableTextX = await textStart();
    await page.mouse.move(edgeX - 66, grabY);
    await paint();
    assert.ok(Math.abs(await textStart() - stableTextX) <= 1, "text keeps its placement while the window moves away");
    for (const offset of [-3, 3, -3, 3, -3, 3]) {
      await page.mouse.move(edgeX + offset, grabY);
      await paint();
      assert.equal(await pipeline.getAttribute("data-preview-avoid"), "wrap",
        "small pointer movement at the edge should not make text flicker between positions");
      assert.ok(Math.abs((await floating.boundingBox()).x - (edgeX + offset - grabX + floatedBox.x)) < 2,
        "the app follows the pointer through heading reflow");
    }
    await page.mouse.up();
    if (process.env.POLAR_DOCS_SCREENSHOT) {
      await page.screenshot({ path: "target/ui-qa/polar-preview-floating.png" });
    }

    await handle.press("ArrowUp");
    assert.ok((await floating.boundingBox()).y <= floatedBox.y - 20);
    const grip = await frame.locator('[data-resize-direction="SouthEast"]').boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2 + 48, grip.y + grip.height / 2, { steps: 8 });
    await page.mouse.up();
    assert.ok((await floating.boundingBox()).width >= floatedBox.width + 40);
    const dragToCorner = async () => {
      const { x, y } = await handle.boundingBox();
      const { width, height } = page.viewportSize();
      await page.mouse.move(x + 10, y + 10);
      await page.mouse.down();
      await page.mouse.move(width - 2, height - 2, { steps: 12 });
      await page.mouse.up();
    };
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    await dragToCorner();
    const corner = await floating.boundingBox();
    const { width, height } = page.viewportSize();
    assert.ok(corner.x + corner.width >= width - 1 && corner.y + corner.height >= height - 1);
    assert.equal(await page.getByRole("button", { name: "Return preview here" }).count(), 0);
    await page.clock.fastForward(18_000);
    await frame.getByLabel("Stream name").press("End");
    await page.clock.fastForward(19_000);
    assert.equal(await floating.count(), 1, "using the app restarts its idle timer");
    await page.clock.fastForward(1_100);
    const motion = await page.waitForFunction(() => {
      const node = document.querySelector(".preview-window.is-floating");
      const animation = node?.getAnimations().find(animation => animation.effect.getTiming().duration === 620);
      if (!animation) return null;
      const { progress } = animation.effect.getComputedTiming();
      return progress > 0.15 && progress < 0.85 ? node.getBoundingClientRect().y : null;
    }, null, { timeout: 2000 });
    const returningY = await motion.jsonValue();
    assert.ok(returningY < corner.y && returningY > dockedBox.y,
      "the idle window morphs into its original position");
    await floating.waitFor({ state: "detached" });
    await page.waitForFunction(() => !document.querySelector("#pipeline-title").hasAttribute("data-preview-avoid"));
    assert.equal(await textStart(), originalTextX);
    assert.equal(await frame.getByLabel("Stream name").inputValue(), "Preview test");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await dragToCorner();
    const scrollBeforeReturn = await page.evaluate(() => {
      window.scrollTo(0, document.querySelector("#how-it-works").offsetTop);
      return window.scrollY;
    });
    await page.clock.fastForward(20_100);
    assert.equal(await floating.count(), 0, "reduced motion docks immediately after the idle timeout");
    assert.equal(await page.evaluate(() => window.scrollY), scrollBeforeReturn,
      "the idle return preserves the visitor's reading position");
    await page.evaluate(() => window.scrollTo(0, 0));

    await frame.getByRole("button", { name: "Open new mini node" }).click();
    const device = page.frameLocator('iframe[title="Polar Stream Mini"]');
    await device.getByRole("button", { name: "Scan" }).click();
    await device.getByLabel("Device", { exact: true }).selectOption({ label: "Simulated Polar H10 (-52 dBm)" });
    await device.getByRole("button", { name: "Connect", exact: true }).click();
    await device.locator("#sample-status").filter({ hasText: /[1-9]\d* ECG/ }).waitFor();
    assert.equal(await device.getByRole("img", { name: /Device battery: 84%/ }).isVisible(), true);
    await device.getByRole("button", { name: "Disconnect" }).click();
    assert.equal(await device.locator("#lsl-status").textContent(), "Off");
    await device.getByRole("button", { name: "Close", exact: true }).click();
    await device.locator("body").waitFor({ state: "detached" });

    await frame.getByRole("button", { name: "Minimize" }).click();
    assert.equal(await frame.locator("body").isVisible(), false);
    await page.getByRole("button", { name: "Restore app preview" }).click();
    assert.equal(await frame.getByLabel("Stream name").inputValue(), "Preview test");

    await page.setViewportSize({ width: 320, height: 640 });
    await assertPageFit(page, "desktop preview at 320 px");
    await frame.getByRole("button", { name: /Add more metrics/ }).click();
    assert.equal(await frame.getByRole("dialog").isVisible(), true);
    await page.keyboard.press("Escape");
    await frame.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Open app preview" }).click();
    await samples.filter({ hasText: /[1-9]\d* ECG/ }).waitFor();
    assert.equal(await frame.getByLabel("Stream name").inputValue(), "Preview test");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }

  const phone = await browser.newPage({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });
  try {
    await phone.goto(url);
    const frame = phone.frameLocator('iframe[title="Polar Stream Mini Mock"]');
    const header = frame.locator(".node-surface > header");
    await header.scrollIntoViewIfNeeded();
    const box = await header.boundingBox();
    assert.ok(box.height >= 44, "the touch drag area is at least 44 CSS pixels high");
    const start = await phone.locator(".preview-window").boundingBox();
    const session = await phone.context().newCDPSession(phone);
    const x = Math.round(box.x + 10);
    const y = Math.round(box.y + box.height - 4);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 100 }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const floated = phone.locator(".preview-window.is-floating");
    await floated.waitFor();
    assert.ok((await header.boundingBox()).y <= box.y - 70);
    const bounds = await floated.boundingBox();
    assert.ok(Math.abs(bounds.width - start.width) < 1, "moving the window preserves its width");
    const nav = await phone.locator(".sidebar nav").boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 320 && bounds.y + bounds.height <= nav.y + 1);
    await assertPageFit(phone, "floating desktop preview on a touch phone");
    if (process.env.POLAR_DOCS_SCREENSHOT) {
      await phone.screenshot({ path: "target/ui-qa/polar-preview-phone.png" });
    }
  } finally {
    await phone.close();
  }
}

async function validatePlayground(url) {
  const playground = await browser.newPage({ viewport: { width: 1100, height: 900 }, hasTouch: true });
  try {
    const errors = [];
    playground.on("pageerror", error => errors.push(error.message));
    playground.on("requestfailed", request => errors.push(request.url()));
    const section = playground.locator("#acc-breathing");
    const destination = new URL("#acc-breathing", url).href;
    await playground.goto(destination);
    await section.getByRole("heading", { name: "Breathing Playground", exact: true }).waitFor();
    await section.getByRole("button", { name: "Try simulation" }).click();
    assert.equal(playground.url(), destination);
    await section.getByRole("button", { name: "Stop simulation" }).waitFor();
    await playground.waitForFunction(() => document.querySelector("#wave-value").textContent !== "—");
    assert.equal(await playground.locator("#mode-label").textContent(), "Waveform");
    await playground.getByRole("radio", { name: "Direction", exact: true }).check();
    assert.equal(await playground.locator("#mode-label").textContent(), "Direction");
    await playground.getByRole("button", { name: "Center radius" }).click();
    const pause = playground.getByRole("button", { name: "Pause circle" });
    await pause.focus();
    await playground.keyboard.press("Enter");
    assert.equal(await playground.getByRole("button", { name: "Resume circle" }).getAttribute("aria-pressed"), "true");
    assert.equal(await playground.getByRole("button", { name: "Pause previews" }).getAttribute("aria-pressed"), "false");
    assert.equal(await section.getByRole("heading", { name: "Circle speed" }).count(), 1);
    assert.ok(await section.getByRole("button", { name: /Calibrate/ }).isEnabled());
    if (process.env.POLAR_DOCS_SCREENSHOT) {
      await section.evaluate(node => {
        node.scrollIntoView({ behavior: "instant" });
        return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      await playground.screenshot({ path: "target/ui-qa/polar-breathing-desktop.png" });
    }
    await playground.setViewportSize({ width: 320, height: 780 });
    if (process.env.POLAR_DOCS_SCREENSHOT) {
      await section.evaluate(node => {
        node.scrollIntoView({ behavior: "instant" });
        return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      await playground.screenshot({ path: "target/ui-qa/polar-breathing-phone.png" });
    }
    await assertPageFit(playground, "ACC playground at 320 px");
    await playground.getByRole("button", { name: "Stop simulation" }).click();
    assert.equal(await playground.locator("#input-label").textContent(), "No input");
    await playground.setViewportSize({ width: 390, height: 844 });
    await playground.goto(url);
    await playground.frameLocator('iframe[title="Polar Stream Mini Mock"]').locator(".node-title").waitFor();
    await playground.getByRole("link", { name: "Breathing Playground", exact: true }).tap({ timeout: 5000 });
    await playground.waitForFunction(() => location.hash === "#acc-breathing" && document.activeElement.id === "acc-breathing");
    await section.getByRole("button", { name: "Try simulation" }).tap();
    await section.locator("#wave-value").filter({ hasText: /\d/ }).waitFor();
    if (!url.startsWith("file:")) {
      await playground.goto(new URL("breathing/", url).href);
      await playground.waitForURL(destination);
      await section.getByRole("button", { name: "Try simulation" }).waitFor();
    }
    assert.deepEqual(errors, []);
  } finally {
    await playground.close();
  }
}
