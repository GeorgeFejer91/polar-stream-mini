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
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => errors.push(request.url()));

  for (const [width, height] of [[1440, 900], [830, 620], [390, 844], [844, 390], [320, 700]]) {
    await page.setViewportSize({ width, height });
    await page.goto(base);
    await page.locator(".download[data-text-fit]").waitFor();
    assert.notEqual(await page.locator(".download").getAttribute("data-text-fit"), "unavailable");
    assert.equal(await page.locator("#device-signals dt").count(), 8);
    const metrics = await page.evaluate(() => window.PolarMetricCatalog.filter(metric =>
      !["raw_ecg", "raw_acc", "heart_rate", "rr_interval"].includes(metric.id)));
    assert.ok(metrics.length >= 50);
    assert.ok(metrics.every(metric => !["Vernier", "Pedometer"].includes(metric.category) && metric.id !== "raw_force"));
    assert.deepEqual(await page.locator(".metric").evaluateAll(rows => rows.map(row => row.id).sort()),
      metrics.map(metric => `metric-${metric.id}`).sort());
    assert.equal(await page.getByRole("img", { name: /live mock session/ }).evaluate(img => img.complete && img.naturalWidth > 0), true);
    await assertPageFit(page, `${width}×${height}`);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "smooth");
  assert.equal(await page.locator(".sidebar").evaluate(node => getComputedStyle(node).position), "sticky");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Skip to content");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "overview");
  await page.getByRole("link", { name: "LSL recording", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => location.hash === "#recording" && document.activeElement.id === "recording");
  await page.waitForFunction(() => window.scrollY > 1000);
  await page.getByRole("link", { name: "H10 signals", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("nav [aria-current]").hash === "#device-signals");
  await page.getByRole("link", { name: "Metric catalog", exact: true }).click();
  await page.getByRole("searchbox", { name: "Find a metric" }).fill("rmssd");
  assert.equal(await page.locator("#metric-rmssd").count(), 1);
  assert.equal(await page.locator("#metric-adr_pca_waveform").count(), 0);
  await page.locator("#metric-rmssd summary").click();
  assert.ok(await page.locator("#metric-rmssd details").getAttribute("open") !== null);
  await page.getByRole("searchbox").fill("not a metric");
  assert.match(await page.getByRole("status").textContent(), /No metrics match/);
  await page.getByRole("searchbox").clear();
  await page.getByLabel("Signal family").selectOption("Breathing");
  assert.equal(await page.locator(".metric-group > h3").textContent(), "Breathing");
  assert.ok(await page.getByRole("link", { name: "Download for Windows" }).getAttribute("href")
    .then(href => href.includes("polar-stream-mini/releases/download/") && href.endsWith("_x64-setup.exe")));

  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "auto");
  await page.setViewportSize({ width: 320, height: 780 });
  await page.addStyleTag({ content: "html {font-size:200%} * {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p {margin-bottom:2em !important}" });
  await assertPageFit(page, "320 px, 200% text and WCAG text spacing");
  assert.deepEqual(errors, []);

  if (process.env.POLAR_DOCS_SCREENSHOT) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base);
    await page.evaluate(() => window.scrollTo(0, 0));
    await fs.mkdir("target/ui-qa", { recursive: true });
    await page.screenshot({ path: "target/ui-qa/polar-pages.png" });
  }
  console.log("PASS: Polar catalog, downloads, keyboard navigation, responsive layout and text fit");
} finally {
  await browser.close();
}

async function assertPageFit(page, specimen) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `Page overflows at ${specimen}`);
  assert.ok(await page.locator(".download").evaluate(node => node.scrollWidth <= node.clientWidth + 1), `Download label overflows at ${specimen}`);
}
