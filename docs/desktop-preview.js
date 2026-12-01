import { measureLineStats, prepareWithSegments } from "./pretext/layout.js";

const home = document.querySelector(".preview-home");
const reopen = document.querySelector(".preview-reopen");
const returnHere = document.querySelector(".preview-return");
const controls = document.querySelector(".preview-controls");
const positionControl = controls.querySelector("select");
const minimized = controls.querySelector(".preview-minimized");
const main = document.querySelector("main");
const nav = document.querySelector(".sidebar nav");
const windows = new Set();
let active;
let nextId = 1;
let layer = 3;
let avoidanceFrame;
let textReady = false;
const visibleCopy = new Set();
const displaced = new Set();
const preparedText = new WeakMap();
const textRange = document.createRange();

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) visibleCopy.add(entry.target);
    else visibleCopy.delete(entry.target);
  }
  scheduleAvoidance();
}, { rootMargin: "48px" });
for (const node of main.querySelectorAll("h1, h2, h3, h4, p, summary, .bibliography li, .download, .playground-link, .catalog-controls, footer")) {
  observer.observe(node);
}
document.fonts.ready.then(() => {
  textReady = true;
  scheduleAvoidance();
});

function visibleWindows() {
  return [...windows].filter(item => item.position && !item.element.hidden);
}

function viewportBounds() {
  const width = document.documentElement.clientWidth;
  const navTop = getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().top : innerHeight;
  const bottom = minimized.childElementCount ? Math.min(navTop, minimized.getBoundingClientRect().top) : navTop;
  return { left: Math.max(0, main.getBoundingClientRect().left), right: width, top: 0, bottom };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

function windowBox(element) {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
}

function floatWindow(item, box, bounds = viewportBounds()) {
  const spaceX = bounds.right - bounds.left;
  const spaceY = bounds.bottom - bounds.top;
  const width = clamp(box.width, Math.min(320, spaceX), spaceX);
  const height = clamp(box.height, Math.min(320, spaceY), spaceY);
  const x = clamp(box.x, bounds.left, bounds.right - width);
  const y = clamp(box.y, bounds.top, bounds.bottom - height);
  item.position = { x, y, width, height };
  item.element.classList.add("is-floating");
  if (item.primary && !item.element.hidden) returnHere.hidden = false;
  Object.assign(item.element.style, {
    left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
  });
  scheduleAvoidance();
}

function dockWindow(item) {
  if (!item.primary) {
    const box = windowBox(home);
    floatWindow(item, { ...item.position, x: box.x, y: box.y });
    return;
  }
  item.position = null;
  returnHere.hidden = true;
  item.element.classList.remove("is-floating");
  for (const property of ["left", "top", "width", "height"]) item.element.style.removeProperty(property);
  scheduleAvoidance();
}

function focusTitle(item) {
  item.frame.contentDocument?.querySelector(".node-title")?.focus({ preventScroll: true });
}

function raiseWindow(item) {
  if (active !== item) item.element.style.zIndex = ++layer;
  active = item;
  controls.hidden = false;
  positionControl.hidden = false;
}

function nextWindow() {
  const item = [...windows].filter(candidate => !candidate.element.hidden)
    .sort((a, b) => Number(b.element.style.zIndex) - Number(a.element.style.zIndex))[0];
  if (item) raiseWindow(item);
  else {
    active = null;
    controls.hidden = minimized.childElementCount === 0;
  }
  positionControl.hidden = !item;
}

function openWindow(mode, isPrimary = false, focus = false) {
  const anchor = active ? windowBox(active.element) : windowBox(home);
  const element = document.createElement("div");
  element.className = "preview-window";
  const frame = document.createElement("iframe");
  frame.title = mode === "mock" ? "Polar Stream Mini Mock" : "Polar Stream Mini";
  frame.src = `mini/index.html?mode=${mode}&window=${isPrimary ? 1 : ++nextId}`;
  const item = { element, frame, mode, primary: isPrimary, focus, position: null };
  frame.addEventListener("mini-preview", event => handleWindowEvent(item, event.detail));
  element.append(frame);
  home.append(element);
  windows.add(item);
  if (!isPrimary) floatWindow(item, { ...anchor, x: anchor.x - 42, y: anchor.y + 32 });
  raiseWindow(item);
  return item;
}

function minimizeWindow(item, focus = true) {
  item.element.hidden = true;
  if (item.primary) returnHere.hidden = true;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = item.primary ? "Restore app preview" : `Restore ${item.frame.title}`;
  button.addEventListener("click", () => {
    item.element.hidden = false;
    button.remove();
    if (item.position) floatWindow(item, item.position);
    raiseWindow(item);
    focusTitle(item);
  });
  minimized.append(button);
  for (const open of visibleWindows()) floatWindow(open, open.position);
  nextWindow();
  if (focus) button.focus({ preventScroll: true });
  scheduleAvoidance();
}

function handleWindowEvent(item, event) {
  switch (event.kind) {
    case "ready":
      if (item.focus) focusTitle(item);
      break;
    case "theme":
      item.frame.style.colorScheme = event.theme;
      break;
    case "activate":
      raiseWindow(item);
      break;
    case "drag-start":
      raiseWindow(item);
      item.drag = { ...windowBox(item.element), direction: event.direction, bounds: viewportBounds() };
      break;
    case "drag-move":
      if (item.drag) dragWindow(item, event.dx, event.dy);
      break;
    case "drag-end":
      item.drag = null;
      break;
    case "nudge": {
      raiseWindow(item);
      const box = windowBox(item.element);
      floatWindow(item, { ...box, x: box.x + event.dx, y: box.y + event.dy });
      break;
    }
    case "dock":
      dockWindow(item);
      break;
    case "position-control":
      raiseWindow(item);
      positionControl.focus();
      break;
    case "fit":
      if (item.position) floatWindow(item, { ...item.position, height: event.height });
      else home.style.setProperty("--preview-height", `${event.height}px`);
      break;
    case "minimize":
      minimizeWindow(item);
      break;
    case "close":
      item.element.remove();
      windows.delete(item);
      nextWindow();
      if (item.primary) {
        returnHere.hidden = true;
        reopen.hidden = false;
        reopen.focus({ preventScroll: true });
      } else if (active) {
        focusTitle(active);
      }
      scheduleAvoidance();
      break;
    case "open":
      openWindow(event.mode, false, true);
      break;
    case "guide":
      if (item.primary) dockWindow(item);
      else minimizeWindow(item, false);
      location.hash = "metrics";
      document.querySelector("#metrics").focus({ preventScroll: true });
      break;
  }
}

function dragWindow(item, dx, dy) {
  const { x, y, width, height, direction, bounds } = item.drag;
  if (!item.position && Math.hypot(dx, dy) < 3) return;
  if (!direction) {
    floatWindow(item, { x: x + dx, y: y + dy, width, height }, bounds);
    return;
  }
  const west = direction.includes("West");
  const east = direction.includes("East");
  const north = direction.includes("North");
  const south = direction.includes("South");
  const minWidth = Math.min(320, bounds.right - bounds.left);
  const minHeight = Math.min(320, bounds.bottom - bounds.top);
  const left = west ? clamp(x + dx, bounds.left, x + width - minWidth) : x;
  const right = east ? clamp(x + width + dx, x + minWidth, bounds.right) : x + width;
  const top = north ? clamp(y + dy, bounds.top, y + height - minHeight) : y;
  const bottom = south ? clamp(y + height + dy, y + minHeight, bounds.bottom) : y + height;
  floatWindow(item, { x: left, y: top, width: right - left, height: bottom - top }, bounds);
}

function scheduleAvoidance() {
  if (avoidanceFrame || (!displaced.size && !visibleWindows().length && !minimized.childElementCount)) return;
  avoidanceFrame = requestAnimationFrame(avoidCopy);
}

function intersects(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function visibleTextBoxes(node) {
  if (!node.matches("h1, h2, h3, h4, p, li")) return [node.getBoundingClientRect()];
  textRange.selectNodeContents(node);
  return [...textRange.getClientRects()];
}

function textPlacement(node, box, obstructions) {
  if (!textReady || !node.matches("h1, h2, h3, h4, p") || !box.width) return null;
  const style = getComputedStyle(node);
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const letterSpacing = parseFloat(style.letterSpacing) || 0;
  const lineHeight = parseFloat(style.lineHeight);
  const text = node.textContent.trim();
  const key = `${font}|${letterSpacing}|${text}`;
  let entry = preparedText.get(node);
  try {
    if (entry?.key !== key) {
      entry = { key, text: prepareWithSegments(text, font, { letterSpacing }) };
      preparedText.set(node, entry);
    }
  } catch {
    return null;
  }
  // Keep the text block's original height so the rest of the guide stays put while dragging.
  const spans = [];
  let start = box.left;
  for (const obstacle of obstructions.toSorted((a, b) => a.left - b.left)) {
    if (obstacle.left > start) spans.push([start, Math.min(box.right, obstacle.left)]);
    start = Math.max(start, obstacle.right);
  }
  if (start < box.right) spans.push([start, box.right]);
  return spans.toSorted(([a, b], [c, d]) => (d - c) - (b - a)).find(([left, right]) => {
    const width = right - left - 3;
    if (width < Math.min(96, box.width) || !lineHeight) return false;
    const stats = measureLineStats(entry.text, width);
    return stats.lineCount * lineHeight <= box.height + 0.5 && stats.maxLineWidth <= width;
  });
}

function avoidCopy() {
  avoidanceFrame = 0;
  for (const node of displaced) {
    node.removeAttribute("data-preview-avoid");
    for (const property of ["--avoid-left", "--avoid-right", "--avoid-height"]) node.style.removeProperty(property);
  }
  displaced.clear();
  const elements = visibleWindows().map(item => item.element);
  if (minimized.childElementCount) elements.push(minimized);
  const obstacles = elements.map(element => {
    const { top, bottom, left, right } = element.getBoundingClientRect();
    return { top: top - 8, bottom: bottom + 8, left: left - 8, right: right + 8 };
  });
  if (!obstacles.length) return;
  const placements = [];
  for (const node of visibleCopy) {
    const box = node.getBoundingClientRect();
    const obstructions = obstacles.filter(obstacle => intersects(box, obstacle));
    if (!obstructions.length || !visibleTextBoxes(node).some(line =>
      obstructions.some(obstacle => intersects(line, obstacle)))) continue;
    const span = textPlacement(node, box, obstructions);
    placements.push({ node, box, span, obstructions });
  }
  for (const { node, box, span } of placements) {
    displaced.add(node);
    node.dataset.previewAvoid = span ? "wrap" : "clear";
    if (span) {
      node.style.setProperty("--avoid-left", `${span[0] - box.left}px`);
      node.style.setProperty("--avoid-right", `${box.right - span[1]}px`);
      node.style.setProperty("--avoid-height", `${box.height}px`);
    }
  }
  // Inline links and custom spacing can change the browser's actual line breaks.
  const missed = placements.filter(({ node, span, box, obstructions }) => span
    && visibleTextBoxes(node).some(line => line.bottom > box.bottom + 1
      || obstructions.some(obstacle => intersects(line, obstacle))));
  for (const { node } of missed) node.dataset.previewAvoid = "clear";
}

positionControl.addEventListener("change", () => {
  const value = positionControl.value;
  positionControl.value = "";
  if (!active) return;
  if (value === "home") {
    dockWindow(active);
    return;
  }
  const bounds = viewportBounds();
  const box = windowBox(active.element);
  const right = bounds.right - box.width;
  const bottom = bounds.bottom - box.height;
  const x = value.endsWith("left") ? bounds.left : value.endsWith("right") ? right : (bounds.left + right) / 2;
  const y = value.startsWith("top") ? bounds.top : value.startsWith("bottom") ? bottom : (bounds.top + bottom) / 2;
  floatWindow(active, { ...box, x, y }, bounds);
});
reopen.addEventListener("click", () => {
  reopen.hidden = true;
  openWindow("mock", true, true);
});
returnHere.addEventListener("click", () => {
  const item = [...windows].find(candidate => candidate.primary);
  if (item) {
    dockWindow(item);
    focusTitle(item);
  }
});
main.addEventListener("focusin", event => {
  if (home.contains(event.target) || controls.contains(event.target)) return;
  const box = event.target.getBoundingClientRect();
  for (const item of visibleWindows()) {
    if (event.target.closest("[data-preview-avoid]") || intersects(box, item.element.getBoundingClientRect())) {
      if (item.primary) dockWindow(item);
      else minimizeWindow(item, false);
    }
  }
});
window.addEventListener("scroll", scheduleAvoidance, { passive: true });
window.addEventListener("resize", () => {
  for (const item of visibleWindows()) floatWindow(item, item.position);
});
openWindow("mock", true);
