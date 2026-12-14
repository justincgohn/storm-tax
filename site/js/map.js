// The county map: two views (modeled building loss, paid flood claims), a
// switch between them, a scale, hover labels, click to select, zoom by buttons
// or pinch.
//
// The pure helpers (fillClass, cssClass, hoverText, scaleEntries) are tested
// in tests/map.test.mjs. create() needs the d3 and topojson globals from
// vendor/.
//
// Selection and URLs are not kept here. select() and zoomTo() only draw; the
// page decides what is selected and what view is showing. The switch calls
// opts.onView(view) and the page calls render() again.

import { TOO_FEW, MODELED_LABELS, CLAIMS_LABELS, FEW_LABEL, NONE_LABEL, NA_LABEL } from "./measure.js";
import { rate } from "./format.js";
import { line } from "./cite.js";

const W = 975;
const H = 610;
const MAX_ZOOM = 8;
const MINUS = "\u2212";
const HATCH_ID = "na-hatch";
const DOTS_ID = "few-dots";

export const VIEW_LABELS = { modeled: "Modeled building loss", claims: "Paid flood claims" };
export const SEARCH_HINT = "This map cannot be used with a keyboard. To pick a county, use the county search box above the map.";
const SEARCH_HINT_ID = "map-search-hint";
export const CLAIMS_NOTE = "Connecticut is not available for claims: its claims use the old counties.";

// "k0".."k4" for a classed county, "few" (1 to 49 paid claims), "none" (no
// paid claims) or "na" (no entry, or a county whose claims cannot be placed).
// `entry` is a counties.json value {m, c}; `view` is "modeled" or "claims".
export function fillClass(entry, view) {
  if (!entry) return "na";
  if (view === "claims") {
    const c = entry.c;
    if (!c || c.na) return "na";
    if (c.n > 0 && c.n < TOO_FEW) return "few";
    if (typeof c.k === "number") return `k${c.k}`;
    return c.k === "few" || c.k === "none" ? c.k : "na";
  }
  const m = entry.m;
  if (!m || typeof m.k !== "number") return "na";
  return `k${m.k}`;
}

// The css class (base.css) for a fillClass result.
export function cssClass(cls) {
  return cls === "na" ? "na" : `cls-${cls}`;
}

function nameOf(fips, meta) {
  const n = meta.names && meta.names[fips];
  return n ? `${n[0]}, ${n[1]}` : "";
}

// One line for the hover label.
export function hoverText(fips, entry, view, meta) {
  const name = nameOf(fips, meta);
  const lead = name ? `${name}. ` : "";
  const cls = fillClass(entry, view);
  if (cls === "na") return `${lead}${NA_LABEL}.`;
  if (view === "claims") {
    if (cls === "few") return `${lead}Too few claims to call.`;
    if (cls === "none") return `${lead}No flood claims paid.`;
    return `${lead}Flood claims: ${rate(entry.c.rate)} per $1 million a year.`;
  }
  return `${lead}${rate(entry.m.rate)} per $1 million of building value.`;
}

// The scale for a view: five classes, then the extra states the view has.
// Each is {label, cls} where cls is a fillClass value.
export function scaleEntries(view) {
  const labels = view === "claims" ? CLAIMS_LABELS : MODELED_LABELS;
  const entries = labels.map((label, i) => ({ label, cls: `k${i}` }));
  if (view === "claims") {
    entries.push({ label: FEW_LABEL, cls: "few" }, { label: NONE_LABEL, cls: "none" }, { label: NA_LABEL, cls: "na" });
  }
  return entries;
}

// The scale title for a view.
export function scaleTitleFor(view, meta) {
  if (view === "claims") {
    const [a, b] = meta.window;
    return `Flood claims paid a year per $1 million of building value, ${a} to ${b}, in ${meta.dollar_year} dollars`;
  }
  return "Modeled building loss a year per $1 million of building value";
}

// ---------- DOM ----------

const reduceMotion = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
function motionMs() {
  return reduceMotion && reduceMotion.matches ? 0 : 250;
}

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

// Draw the map in `el`. `shapes` is counties.topo.json. Options:
//   meta                  meta.json
//   onSelect(fips)        a county was clicked or tapped
//   onHover(fips|null)    the pointer entered or left a county
//   onView(view)          the switch was pressed ("modeled" or "claims")
// Returns {render(counties, view), select(fips), zoomTo(fips)}.
export function create(el, shapes, opts) {
  const { d3, topojson } = globalThis;
  const meta = opts.meta;
  let rows = {};
  let view = "modeled";
  let selected = null;

  const features = topojson.feature(shapes, shapes.objects.counties).features;
  const byId = new Map(features.map((f) => [String(f.id), f]));
  const projection = d3.geoAlbersUsa().fitSize([W, H], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);

  const box = h("div", { class: "map-box" });
  const label = h("div", { class: "map-label", "aria-hidden": "true" });
  label.hidden = true;

  const zoomIn = h("button", { type: "button", class: "map-zoom-button", "aria-label": "Zoom in", text: "+" });
  const zoomOut = h("button", { type: "button", class: "map-zoom-button", "aria-label": "Zoom out", text: MINUS });
  const zoomReset = h("button", { type: "button", class: "map-zoom-button map-zoom-reset", text: "Reset" });
  zoomReset.setAttribute("aria-label", "Reset zoom");
  const zoomBar = h("div", { class: "map-zoom no-print", role: "group", "aria-label": "Map zoom" }, zoomIn, zoomOut, zoomReset);

  const buttons = Object.entries(VIEW_LABELS).map(([key, text]) => {
    const button = h("button", { type: "button", class: "toggle-button", text });
    button.addEventListener("click", () => {
      if (key !== view && opts.onView) opts.onView(key);
    });
    return [key, button];
  });
  const switcher = h(
    "div",
    { class: "toggle map-switch no-print", role: "group", "aria-label": "Map view" },
    ...buttons.map(([, b]) => b),
  );
  const sourceLine = h("p", { class: "source-line" });
  const note = h("p", { class: "map-note" });

  const scaleTitle = h("p", { class: "map-scale-title" });
  const classList = h("ol", { class: "map-classes" });
  const keys = h("ul", { class: "map-keys" });
  const scale = h(
    "div",
    { class: "map-scale" },
    scaleTitle,
    h("div", { class: "map-scale-row" }, h("div", { class: "map-classes-wrap" }, classList), keys),
  );
  const stage = h("div", { class: "map-stage" }, box);
  el.replaceChildren(switcher, stage, scale, sourceLine, note);

  // The shapes are not reachable by keyboard. The search box is the way to pick
  // a county without a mouse, and this hint says so to a screen reader.
  const hint = h("p", { class: "visually-hidden", id: SEARCH_HINT_ID, text: SEARCH_HINT });
  box.append(hint);

  const svg = d3
    .select(box)
    .append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("role", "img");

  const pattern = svg
    .append("defs")
    .append("pattern")
    .attr("id", HATCH_ID)
    .attr("patternUnits", "userSpaceOnUse")
    .attr("patternTransform", "rotate(45)");
  const hatchBg = pattern.append("rect").attr("class", "map-hatch-bg");
  const hatchLine = pattern.append("line").attr("class", "map-hatch-line");
  // Too few to call: dots on the light neutral, so it differs from "no claims
  // paid" (plain, outlined) and "not available" (hatch) by pattern.
  const dots = svg
    .select("defs")
    .append("pattern")
    .attr("id", DOTS_ID)
    .attr("patternUnits", "userSpaceOnUse");
  const dotsBg = dots.append("rect").attr("class", "map-dots-bg");
  const dotsDot = dots.append("circle").attr("class", "map-dots-dot");

  const g = svg.append("g");
  const countyPaths = g
    .append("g")
    .attr("class", "map-counties")
    .selectAll("path")
    .data(features)
    .join("path")
    .attr("class", "map-county")
    .attr("d", path);
  g.append("path")
    .attr("class", "map-states")
    .attr("d", path(topojson.mesh(shapes, shapes.objects.states, (a, b) => a !== b)));
  g.append("path")
    .attr("class", "map-nation")
    .attr("d", path(topojson.mesh(shapes, shapes.objects.states, (a, b) => a === b)));
  const selectPath = g.append("path").attr("class", "map-selected");
  const hoverPath = g.append("path").attr("class", "map-hover");

  // The hatch lives in map units, so it is resized to keep about 5 screen
  // pixels between lines at any width and zoom.
  let zoomK = 1;
  function updateHatch() {
    const px = box.clientWidth / W || 1;
    const u = 1 / (px * zoomK);
    const size = 5 * u;
    pattern.attr("width", size).attr("height", size);
    hatchBg.attr("width", size).attr("height", size);
    hatchLine.attr("x1", size / 2).attr("x2", size / 2).attr("y1", 0).attr("y2", size).attr("stroke-width", 1.1 * u);
    const gap = 6 * u;
    dots.attr("width", gap).attr("height", gap);
    dotsBg.attr("width", gap).attr("height", gap);
    dotsDot.attr("cx", gap / 2).attr("cy", gap / 2).attr("r", 0.9 * u);
  }
  const resizer = typeof ResizeObserver === "function" ? new ResizeObserver(updateHatch) : null;
  if (resizer) resizer.observe(box);

  // ---------- Fill and scale ----------
  function render(counties, nextView) {
    rows = counties || {};
    view = nextView === "claims" ? "claims" : "modeled";
    for (const [key, button] of buttons) button.setAttribute("aria-pressed", String(key === view));
    const tally = { k0: 0, k1: 0, k2: 0, k3: 0, k4: 0, few: 0, none: 0, na: 0 };
    countyPaths.each(function (f) {
      const cls = fillClass(rows[String(f.id)], view);
      tally[cls] += 1;
      this.setAttribute("class", `map-county ${cssClass(cls)}`);
      this.style.fill = cls === "na" ? `url(#${HATCH_ID})` : cls === "few" ? `url(#${DOTS_ID})` : "";
    });
    const entries = scaleEntries(view);
    const parts = entries.map((e) => `${tally[e.cls]} ${e.label.toLowerCase()}`);
    const title = scaleTitleFor(view, meta);
    svg.attr("aria-label", `Map of ${features.length} counties, ${VIEW_LABELS[view].toLowerCase()}. ${title}. ${parts.join(", ")}.`);
    svg.attr("aria-describedby", SEARCH_HINT_ID);
    scaleTitle.textContent = title;
    classList.replaceChildren(
      ...entries.slice(0, 5).map((e) => {
        const bar = h("span", { class: `map-class-bar bar-${e.cls}`, "aria-hidden": "true" });
        return h("li", { class: "map-class" }, bar, h("span", { class: "map-class-name", text: e.label }));
      }),
    );
    classList.setAttribute("aria-label", title);
    keys.replaceChildren(
      ...entries.slice(5).map((e) =>
        h("li", { class: "map-key" }, h("span", { class: `swatch ${e.cls}`, "aria-hidden": "true" }), e.label),
      ),
    );
    sourceLine.textContent = line(view);
    note.textContent = view === "claims" ? CLAIMS_NOTE : "";
    note.hidden = view !== "claims";
    if (hovered) showLabel(hovered, lastPoint);
  }

  // ---------- Hover and select ----------
  let hovered = null;
  let lastPoint = [0, 0];

  function showLabel(f, [x, y]) {
    const key = String(f.id);
    label.replaceChildren(h("span", { text: hoverText(key, rows[key], view, meta) }));
    label.hidden = false;
    const bw = box.clientWidth;
    const lw = label.offsetWidth;
    const lh = label.offsetHeight;
    let left = x + 14;
    if (left + lw > bw) left = Math.max(0, x - 14 - lw);
    let top = y - lh - 10;
    if (top < 0) top = y + 16;
    label.style.left = `${left}px`;
    label.style.top = `${top}px`;
  }

  function pointIn(event) {
    const r = box.getBoundingClientRect();
    return [event.clientX - r.left, event.clientY - r.top];
  }

  function enter(event, f) {
    if (hovered !== f) {
      hovered = f;
      hoverPath.attr("d", path(f));
      if (opts.onHover) opts.onHover(String(f.id));
    }
    lastPoint = pointIn(event);
    showLabel(f, lastPoint);
  }

  function leave() {
    if (!hovered) return;
    hovered = null;
    hoverPath.attr("d", null);
    label.hidden = true;
    if (opts.onHover) opts.onHover(null);
  }

  // Mouse and pen show the label on hover. Touch fires pointerenter just
  // before pointerdown, so touch is handled in pointerdown alone: a tap opens
  // the label and a second tap on the same county closes it.
  countyPaths
    .on("pointerenter", (event, f) => {
      if (event.pointerType !== "touch") enter(event, f);
    })
    .on("pointermove", (event, f) => {
      lastPoint = pointIn(event);
      if (hovered === f) showLabel(f, lastPoint);
    })
    .on("pointerdown", (event, f) => {
      if (event.pointerType !== "touch") return;
      if (hovered === f && !label.hidden) leave();
      else enter(event, f);
    })
    .on("pointerleave", (event) => {
      if (event.pointerType === "mouse") leave();
    })
    .on("click", (event, f) => {
      if (opts.onSelect) opts.onSelect(String(f.id));
    });
  box.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") leave();
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    if (!(event.target instanceof Element) || !event.target.closest(".map-county")) leave();
  });
  box.addEventListener("pointercancel", (event) => {
    if (event.pointerType === "touch") leave();
  });

  // ---------- Zoom ----------
  // Buttons and pinch only. The scroll wheel, double click and double tap are
  // left to the page. At full view a one-finger touchmove is stopped before
  // d3 sees it, so the page scrolls.
  const zoom = d3
    .zoom()
    .scaleExtent([1, MAX_ZOOM])
    .extent([[0, 0], [W, H]])
    .translateExtent([[0, 0], [W, H]])
    .filter((event) => {
      if (event.type === "wheel" || event.type === "dblclick") return false;
      return !event.ctrlKey && !event.button;
    })
    .on("zoom", (event) => {
      zoomK = event.transform.k;
      g.attr("transform", event.transform);
      if (event.sourceEvent && event.sourceEvent.type === "touchmove") leave();
      box.classList.toggle("is-zoomed", zoomK > 1);
      updateHatch();
    });
  svg.call(zoom).on("dblclick.zoom", null);
  box.addEventListener(
    "touchmove",
    (event) => {
      if (zoomK <= 1 && event.touches.length < 2) event.stopPropagation();
    },
    { capture: true, passive: true },
  );

  const zoomBy = (factor) => svg.transition().duration(motionMs()).call(zoom.scaleBy, factor);
  zoomIn.addEventListener("click", () => zoomBy(1.6));
  zoomOut.addEventListener("click", () => zoomBy(1 / 1.6));
  zoomReset.addEventListener("click", () => svg.transition().duration(motionMs()).call(zoom.transform, d3.zoomIdentity));
  box.append(label);
  stage.append(zoomBar);

  // ---------- Public ----------
  // Outline one county, or clear the outline with null.
  function select(fips) {
    const f = fips == null ? null : byId.get(String(fips));
    selected = f ? String(fips) : null;
    selectPath.attr("d", f ? path(f) : null);
  }

  // Zoom in on one county, to at most MAX_ZOOM and at least the current view.
  function zoomTo(fips) {
    const f = fips == null ? null : byId.get(String(fips));
    if (!f) return;
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    const k = Math.max(1, Math.min(MAX_ZOOM, 0.25 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    const t = d3.zoomIdentity
      .translate(W / 2, H / 2)
      .scale(k)
      .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(motionMs()).call(zoom.transform, t);
  }

  updateHatch();
  return { render, select, zoomTo, get selected() { return selected; } };
}
