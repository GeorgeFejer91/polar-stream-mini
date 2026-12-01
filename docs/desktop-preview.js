import { measureLineStats, prepareWithSegments } from "./pretext/layout.js";

const home = document.querySelector(".preview-home");
const reopen = document.querySelector(".preview-reopen");
const minimized = document.querySelector(".preview-minimized");
const main = document.querySelector("main");
const nav = document.querySelector(".sidebar nav");
const windows = new Set();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let active;
let nextId = 1;
let layer = 3;
let avoidanceFrame;
let textReady = false;
const visibleCopy = new Set();
const displaced = new Map();
const preparedText = new WeakMap();
const textRange = document.createRange();

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) visibleCopy.add(entry.target);
    else visibleCopy.delete(entry.target);
  }
  scheduleAvoidance();
}, { rootMargin: "48px" });
for (const node of main.querySelectorAll("h1, h2, h3, h4, p, summary, .pipeline-copy li, .bibliography li, .download, .playground-link, .catalog-controls, footer")) {
  observer.observe(node);
}
document.fonts.ready.then(() => {
  textReady = true;
  for (const node of displaced.keys()) restoreCopy(node);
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

function translation(x, y) {
  return `translate3d(${x}px, ${y}px, 0)`;
}

function floatWindow(item, box, bounds = viewportBounds()) {
  const spaceX = bounds.right - bounds.left;
  const spaceY = bounds.bottom - bounds.top;
  const width = Math.min(box.width, spaceX);
  const height = Math.min(box.height, spaceY);
  const x = clamp(box.x, bounds.left, bounds.right - width);
  const y = clamp(box.y, bounds.top, bounds.bottom - height);
  const previous = item.position;
  item.position = { x, y, width, height };
  if (!previous) item.element.classList.add("is-floating");
  if (x !== previous?.x || y !== previous?.y) item.element.style.transform = translation(x, y);
  if (width !== previous?.width) item.element.style.width = `${width}px`;
  if (height !== previous?.height) item.element.style.height = `${height}px`;
  if (!item.drag) scheduleReturn(item);
  scheduleAvoidance();
}

function scheduleReturn(item) {
  if (!item.primary) return;
  clearTimeout(item.returnTimer);
  if (!item.position || item.drag || item.returning || item.element.hidden) return;
  item.returnTimer = setTimeout(() => {
    if (reducedMotion.matches) {
      dockWindow(item);
      return;
    }
    const from = item.position;
    const to = windowBox(home);
    const y = clamp(to.y, -to.height, innerHeight);
    const animation = item.element.animate([
      { transform: translation(from.x, from.y) },
      { transform: `${translation(to.x, y)} scale(${to.width / from.width}, ${to.height / from.height})` },
    ], { duration: 620, easing: "linear", fill: "forwards" });
    item.returning = animation;
    animation.onfinish = () => {
      if (item.returning === animation) dockWindow(item);
    };
  }, 20_000);
}

function interruptReturn(item) {
  if (!item.returning) return;
  const box = windowBox(item.element);
  item.returning.cancel();
  item.returning = null;
  floatWindow(item, box);
}

function dockWindow(item) {
  if (!item.primary) {
    const box = windowBox(home);
    floatWindow(item, { ...item.position, x: box.x, y: box.y });
    return;
  }
  clearTimeout(item.returnTimer);
  item.returning?.cancel();
  item.returning = null;
  item.position = null;
  item.element.classList.remove("is-floating");
  for (const property of ["transform", "width", "height"]) item.element.style.removeProperty(property);
  scheduleAvoidance();
}

function focusTitle(item) {
  item.frame.contentDocument?.querySelector(".node-title")?.focus({ preventScroll: true });
}

function raiseWindow(item) {
  if (active !== item) item.element.style.zIndex = ++layer;
  active = item;
}

function nextWindow() {
  const item = [...windows].filter(candidate => !candidate.element.hidden)
    .sort((a, b) => Number(b.element.style.zIndex) - Number(a.element.style.zIndex))[0];
  if (item) raiseWindow(item);
  else active = null;
}

function openWindow(mode, isPrimary = false, focus = false) {
  const anchor = active ? windowBox(active.element) : windowBox(home);
  const element = document.createElement("div");
  element.className = "preview-window";
  const frame = document.createElement("iframe");
  frame.title = mode === "mock" ? "Polar Stream Mini Mock" : "Polar Stream Mini";
  frame.src = `mini/index.html?v=guide-acc&mode=${mode}&window=${isPrimary ? 1 : ++nextId}`;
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
  interruptReturn(item);
  item.element.hidden = true;
  scheduleReturn(item);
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
      interruptReturn(item);
      raiseWindow(item);
      scheduleReturn(item);
      break;
    case "drag-start":
      raiseWindow(item);
      item.drag = { ...windowBox(item.element), direction: event.direction, bounds: viewportBounds() };
      scheduleReturn(item);
      break;
    case "drag-move":
      if (item.drag) {
        item.drag.point = event;
        scheduleAvoidance();
      }
      break;
    case "drag-end": {
      applyDrag(item);
      const height = item.drag?.fitHeight;
      item.drag = null;
      if (height) fitWindow(item, height);
      scheduleReturn(item);
      scheduleAvoidance();
      break;
    }
    case "nudge": {
      raiseWindow(item);
      const box = windowBox(item.element);
      floatWindow(item, { ...box, x: box.x + event.dx, y: box.y + event.dy });
      break;
    }
    case "dock":
      dockWindow(item);
      break;
    case "fit":
      if (item.drag) item.drag.fitHeight = event.height;
      else fitWindow(item, event.height);
      break;
    case "minimize":
      minimizeWindow(item);
      break;
    case "close":
      item.element.remove();
      clearTimeout(item.returnTimer);
      item.returning?.cancel();
      windows.delete(item);
      nextWindow();
      if (item.primary) {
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

function fitWindow(item, height) {
  if (item.position && !item.returning) floatWindow(item, { ...item.position, height });
  else home.style.setProperty("--preview-height", `${height}px`);
}

function applyDrag(item) {
  if (!item.drag?.point) return;
  const { dx, dy } = item.drag.point;
  item.drag.point = null;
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
  const minWidth = Math.min(width, 320, bounds.right - bounds.left);
  const minHeight = Math.min(height, 320, bounds.bottom - bounds.top);
  const left = west ? clamp(x + dx, bounds.left, x + width - minWidth) : x;
  const right = east ? clamp(x + width + dx, x + minWidth, bounds.right) : x + width;
  const top = north ? clamp(y + dy, bounds.top, y + height - minHeight) : y;
  const bottom = south ? clamp(y + height + dy, y + minHeight, bounds.bottom) : y + height;
  floatWindow(item, { x: left, y: top, width: right - left, height: bottom - top }, bounds);
}

function scheduleAvoidance() {
  if (avoidanceFrame || (!displaced.size && !minimized.childElementCount
    && ![...windows].some(item => !item.element.hidden && (item.position || item.drag?.point)))) return;
  avoidanceFrame = requestAnimationFrame(() => {
    for (const item of windows) applyDrag(item);
    avoidCopy();
    avoidanceFrame = 0;
  });
}

function intersects(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function visibleTextBoxes(node) {
  if (!node.matches("h1, h2, h3, h4, p, li")) return [node.getBoundingClientRect()];
  textRange.selectNodeContents(node);
  return [...textRange.getClientRects()];
}

function textPlacement(node, box, obstructions, previous) {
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
  const previousStart = previous?.span ? previous.span[0] - previous.box.left + box.left : null;
  spans.sort(([a, b], [c, d]) => (previousStart === null ? 0
    : Math.abs(a - previousStart) - Math.abs(c - previousStart)) || (d - c) - (b - a));
  const fits = ([left, right]) => {
    const width = right - left - 3;
    if (width < Math.min(96, box.width) || !lineHeight) return false;
    const stats = measureLineStats(entry.text, width);
    return stats.lineCount * lineHeight <= box.height + 0.5 && stats.maxLineWidth <= width;
  };
  // Leave room for small pointer movements before measuring another text layout.
  const bufferedSpans = spans.map(([left, right]) => [
    left === box.left ? left : left + 12,
    right === box.right ? right : right - 12,
  ]);
  return bufferedSpans.find(fits) || spans.find(fits);
}

function restoreCopy(node) {
  node.removeAttribute("data-preview-avoid");
  for (const property of ["--avoid-left", "--avoid-right", "--avoid-height"]) node.style.removeProperty(property);
  displaced.delete(node);
}

function avoidCopy() {
  const elements = visibleWindows().map(item => item.element);
  if (minimized.childElementCount) elements.push(minimized);
  const obstacles = elements.map(element => {
    const { top, bottom, left, right } = element.getBoundingClientRect();
    return { top: top - 8, bottom: bottom + 8, left: left - 8, right: right + 8 };
  });
  for (const [node, state] of displaced) {
    if (!obstacles.length || !visibleCopy.has(node) || node.textContent !== state.text) restoreCopy(node);
  }
  if (!obstacles.length) return;
  // Keep the new placement until the window moves clear of the original lines.
  const leaveZones = obstacles.map(({ left, top, right, bottom }) => ({
    left: left - 12, top: top - 12, right: right + 12, bottom: bottom + 12,
  }));
  const dragging = [...windows].some(item => item.drag);
  const placements = [];
  const restore = [];
  for (const node of visibleCopy) {
    const box = node.getBoundingClientRect();
    const obstructions = obstacles.filter(obstacle => intersects(box, obstacle));
    const previous = displaced.get(node);
    if (!previous && !obstructions.length) continue;
    const lines = previous ? previous.lines.map(line => ({
      left: line.left + box.left - previous.box.left, right: line.right + box.left - previous.box.left,
      top: line.top + box.top - previous.box.top, bottom: line.bottom + box.top - previous.box.top,
    })) : visibleTextBoxes(node);
    const overlaps = zones => lines.some(line => zones.some(obstacle => intersects(line, obstacle)));
    const offset = previous ? box.left - previous.box.left : 0;
    const placementCovered = previous?.span && obstructions.some(obstacle =>
      obstacle.right > previous.span[0] + offset && obstacle.left < previous.span[1] + offset);
    if (!overlaps(obstructions) && (!previous || !overlaps(leaveZones))) {
      if (previous) restore.push(node);
      continue;
    }
    if (previous?.span && !placementCovered) continue;
    if (dragging && previous && !previous.span) continue;
    const span = textPlacement(node, box, obstructions, previous);
    placements.push({ node, box, span, obstructions, lines, text: node.textContent });
  }
  for (const node of restore) restoreCopy(node);
  for (const placement of placements) {
    const { node, box, span } = placement;
    displaced.set(node, placement);
    const mode = span ? "wrap" : "clear";
    if (node.dataset.previewAvoid !== mode) node.dataset.previewAvoid = mode;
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
  for (const placement of missed) {
    placement.span = null;
    placement.node.dataset.previewAvoid = "clear";
  }
}

reopen.addEventListener("click", () => {
  reopen.hidden = true;
  openWindow("mock", true, true);
});
main.addEventListener("focusin", event => {
  if (home.contains(event.target) || minimized.contains(event.target)) return;
  const box = event.target.getBoundingClientRect();
  for (const item of visibleWindows()) {
    if (event.target.closest("[data-preview-avoid]") || intersects(box, item.element.getBoundingClientRect())) {
      if (item.primary) dockWindow(item);
      else minimizeWindow(item, false);
    }
  }
});
window.addEventListener("scroll", () => {
  for (const item of visibleWindows()) interruptReturn(item);
  scheduleAvoidance();
}, { passive: true });
window.addEventListener("resize", () => {
  for (const node of displaced.keys()) restoreCopy(node);
  for (const item of visibleWindows()) {
    if (item.returning) dockWindow(item);
    else floatWindow(item, item.position);
  }
});
openWindow("mock", true);
