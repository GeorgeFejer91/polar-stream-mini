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

  const expected = await page.evaluate(() => window.PolarMetricCatalog.map(metric => "metric-" + metric.id));
  expected.push("metric-signal_status", "metric-all_in_one");
  const coverage = await page.locator(".metric").evaluateAll(rows => rows.map(row => ({
    id: row.id,
    plots: row.querySelectorAll("svg[role=img]").length,
    description: row.querySelector(".metric-description").textContent,
    citations: [...row.querySelectorAll(".citations a")].map(link => link.hash),
  })));
  assert.deepEqual(coverage.map(row => row.id).sort(), expected.sort());
  for (const row of coverage) {
    assert.equal(row.plots, row.id === "metric-raw_acc" ? 3 : 1, row.id);
    assert.ok(row.description.length > 35 && row.citations.length, row.id);
  }
  const citations = await page.locator(".citations a").evaluateAll(links =>
    [...new Set(links.map(link => link.hash.slice(1)))].sort());
  const references = await page.locator(".bibliography li").evaluateAll(entries =>
    entries.map(entry => ({ id: entry.id, href: entry.querySelector("a")?.href })));
  assert.deepEqual(references.map(reference => reference.id).sort(), citations);
  assert.ok(references.every(reference => reference.href?.startsWith("https://")));
  assert.equal(await page.locator("main > section").count(), 5);
  assert.equal(await page.locator(".brand img").getAttribute("src"), "polar.svg");
  assert.equal(await page.getByRole("img", { name: /selected LSL outputs/ }).evaluate(img => img.complete && img.naturalWidth > 0), true);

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
  await page.getByRole("link", { name: "How it works", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("nav [aria-current]").hash === "#how-it-works");
  await page.getByRole("link", { name: "ACC breathing", exact: true }).click();
  await page.waitForFunction(() => location.hash === "#acc-breathing" && document.activeElement.id === "acc-breathing");
  const playgroundLink = page.getByRole("link", { name: "Open ACC breathing playground" });
  const playgroundUrl = await playgroundLink.evaluate(link => link.href);
  assert.ok(playgroundUrl.endsWith("/breathing/"));
  await page.getByRole("link", { name: "Outputs", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("nav [aria-current]").hash === "#metrics");

  const ecg = page.locator("#metric-raw_ecg .trace-track");
  await page.locator("#metric-raw_ecg .signal").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#metric-raw_ecg .trace-track")).animationPlayState === "running");
  const firstTransform = await ecg.evaluate(node => getComputedStyle(node).transform);
  await page.waitForFunction(previous => getComputedStyle(document.querySelector("#metric-raw_ecg .trace-track")).transform !== previous, firstTransform);
  assert.equal(await page.locator("#metric-signal_status .signal").getAttribute("data-mode"), "events");
  assert.equal(await page.locator("#metric-signal_status g.trace-track circle").count(), 4);
  assert.equal(await page.locator("#metric-adr_moving_average_phase .signal").getAttribute("data-mode"), "step");
  assert.equal(await page.locator("#metric-adr_interval_mse .trace-track").evaluate(node => getComputedStyle(node).animationPlayState), "paused");
  const pause = page.getByRole("button", { name: "Pause previews" });
  await pause.focus();
  await page.keyboard.press("Space");
  assert.equal(await pause.getAttribute("aria-pressed"), "true");
  assert.equal(await ecg.evaluate(node => getComputedStyle(node).animationPlayState), "paused");
  await page.keyboard.press("Space");
  assert.equal(await pause.getAttribute("aria-pressed"), "false");

  const search = page.getByRole("searchbox", { name: "Find an output" });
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
  assert.match(await page.getByRole("status").textContent(), /No outputs match/);
  await search.clear();
  await page.getByLabel("Signal family").selectOption("Breathing");
  assert.deepEqual(await page.locator(".metric-group:visible > h3").allTextContents(), ["Breathing"]);
  await page.getByLabel("Signal family").selectOption("");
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
  assert.deepEqual(errors, []);
  await validatePlayground(playgroundUrl);
  console.log("PASS: five sections, " + coverage.length + " outputs, " + references.length
    + " bibliography entries, SVG playback, keyboard, reduced motion, responsive text fit, and ACC playground");
} finally {
  await browser.close();
}

async function assertPageFit(page, specimen) {
  const overflows = await page.evaluate(() => {
    const bad = [...document.querySelectorAll(".metric-body, .metric-copy, .metric-charts, .download, .playground-link, .signal, .catalog-controls")]
      .filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 2)
      .map(node => node.id || node.className);
    if (document.documentElement.scrollWidth > window.innerWidth) bad.push("page");
    return bad;
  });
  assert.deepEqual(overflows, [], "Unexpected overflow at " + specimen);
}

async function validatePlayground(url) {
  const playground = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  try {
    const errors = [];
    playground.on("pageerror", error => errors.push(error.message));
    playground.on("requestfailed", request => errors.push(request.url()));
    await playground.goto(url.startsWith("file:") ? new URL("index.html", url).href : url);
    await playground.getByRole("heading", { name: "ACC breathing playground" }).waitFor();
    assert.ok((await playground.getByRole("link", { name: "← Polar Stream Mini" })
      .getAttribute("href")).endsWith("#acc-breathing"));
    await playground.getByRole("button", { name: "Try simulation" }).click();
    await playground.waitForFunction(() => document.querySelector("#wave-value").textContent !== "—");
    assert.equal(await playground.locator("#mode-label").textContent(), "Waveform");
    await playground.getByRole("radio", { name: "Phase", exact: true }).check();
    assert.equal(await playground.locator("#mode-label").textContent(), "Phase");
    await playground.getByRole("button", { name: "Center radius" }).click();
    const pause = playground.getByRole("button", { name: "Pause circle" });
    await pause.focus();
    await playground.keyboard.press("Enter");
    assert.equal(await playground.getByRole("button", { name: "Resume circle" }).getAttribute("aria-pressed"), "true");
    await playground.setViewportSize({ width: 320, height: 720 });
    await assertPageFit(playground, "ACC playground at 320 px");
    await playground.getByRole("button", { name: "Stop simulation" }).click();
    assert.equal(await playground.locator("#input-label").textContent(), "No input");
    assert.deepEqual(errors, []);
  } finally {
    await playground.close();
  }
}
