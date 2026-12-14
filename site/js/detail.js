// The county detail, in the order of spec 6.3: the modeled sentence, the key
// figures, loss by hazard, the claims sentences, paid each year, and a closing
// line that says the two measures differ.
//
// Pure helpers (keyFigures, summary, claimsRows) are tested in
// tests/detail.test.mjs. render() needs a DOM and the d3 global.
//
// Nothing here keeps the selection or writes URLs. The close button calls
// ctx.onClose().

import { money, rate } from "./format.js";
import { line } from "./cite.js";
import { TOO_FEW } from "./measure.js";
import { labelFor } from "./search.js";
import { OTHER_LABEL, hazardRows, modeledSentence, claimsSentence, nonresSentence } from "./rules.js";
import * as hbars from "./charts/hbars.js";
import * as bars from "./charts/bars.js";

export const CLOSING = "Modeled loss covers 18 hazards, insured or not. Paid claims cover flood only, for insured buildings. They measure different things.";

// ---------- Pure helpers ----------

// The key figures for the modeled view: [{label, value}].
export function keyFigures(m, meta) {
  let top = "None";
  let best = 0;
  m.hz.forEach((v, i) => {
    if (v > best) {
      best = v;
      top = meta.hazards[i].label;
    }
  });
  return [
    { label: "Building loss a year", value: money(m.loss) },
    { label: "Building value", value: money(m.value) },
    { label: "Per $1 million", value: rate(m.rate) },
    { label: "Top hazard", value: top },
  ];
}

// The place as written: "Chester County, PA".
function placeOf(meta, fips) {
  const n = meta.names && Object.hasOwn(meta.names, fips) ? meta.names[fips] : null;
  return n ? labelFor({ name: n[0], state: n[1] }) : String(fips);
}

// The text of the detail for one county, DOM-free. Returns null when the county
// has no row. Otherwise {place, name, m, c, modeled, claims, nonres}.
export function summary({ fips, meta, counties }) {
  const row = counties && Object.hasOwn(counties, fips) ? counties[fips] : null;
  if (!row) return null;
  const place = placeOf(meta, fips);
  const name = meta.names && Object.hasOwn(meta.names, fips) ? meta.names[fips][0] : place;
  return {
    place,
    name,
    m: row.m,
    c: row.c,
    modeled: modeledSentence(place, row.m),
    claims: claimsSentence(place, row.c, meta),
    nonres: nonresSentence(row.c),
  };
}

// Options for bars.draw for the paid-each-year chart, or null when the county
// has no claims figures. A county with no paid claims gets all zeros and no mark.
export function claimsRows(c, meta) {
  if (!c || c.na) return null;
  const [from, to] = meta.window;
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (c.y.length !== years.length) throw new Error(`Expected ${years.length} yearly values, got ${c.y.length}`);
  return { years, values: c.y, markYear: c.n < TOO_FEW ? null : (c.ly ?? null), format: money };
}

// ---------- DOM ----------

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

function figure(label, value) {
  return h("div", { class: "figure" }, h("dt", { text: label }), h("dd", {}, h("div", { class: "figure-value num", text: value })));
}

function exhibit(id, title, dek, source) {
  const section = h("section", { class: "detail-exhibit", "aria-labelledby": `${id}-title` }, h("h3", { class: "exhibit-title", id: `${id}-title`, text: title }));
  if (dek) section.append(h("p", { class: "dek", text: dek }));
  const box = h("div", { class: "chart-box" });
  section.append(box, h("p", { class: "source-line", text: source }));
  return { section, box };
}

/**
 * render(el, {fips, meta, national, counties, onClose})
 * Draws the detail for one county into el and shows it. Returns the heading
 * element so the page can move focus to it.
 */
export function render(el, ctx) {
  const { fips, meta, counties } = ctx;
  const s = summary({ fips, meta, counties });
  if (!s) {
    clear(el);
    return null;
  }
  const [from, to] = meta.window;

  el.hidden = false;
  el.classList.add("detail");
  el.setAttribute("aria-labelledby", "detail-title");

  const close = h("button", { type: "button", class: "button detail-close no-print", text: "Close" });
  close.addEventListener("click", () => ctx.onClose && ctx.onClose());
  const heading = h("h2", { class: "exhibit-title detail-name", id: "detail-title", tabindex: "-1", text: s.place });
  const head = h("div", { class: "detail-head" }, h("div", {}, h("p", { class: "detail-kicker", text: "County" }), heading), close);
  const parts = [head];
  const draws = [];

  // 1 and 2: the modeled sentence and the key figures.
  parts.push(
    h("div", { class: "detail-text" }, h("p", { class: "detail-headline", text: s.modeled })),
    h("dl", { class: "figures detail-figures" }, ...keyFigures(s.m, meta).map((f) => figure(f.label, f.value))),
  );

  // 3: loss by hazard.
  const rows = hazardRows(s.m.hz, meta.hazards.map((x) => x.label));
  const hazards = exhibit(
    "detail-hazards",
    `Modeled building loss by hazard, ${s.name}`,
    "Dollars a year, with each hazard's share of the county total." +
      (rows.at(-1)?.label === OTHER_LABEL ? " Hazards under 1% are grouped." : ""),
    line("modeled"),
  );
  const hazardLabel = rows.length
    ? `Modeled building loss by hazard, ${s.place}: ${rows.map((r) => `${r.label} ${money(r.value)}`).join("; ")}.`
    : `Modeled building loss by hazard, ${s.place}: no loss.`;
  if (rows.length) {
    draws.push(() => hbars.draw(hazards.box, rows, { animate: false, label: hazardLabel }));
  } else {
    hazards.box.append(h("p", { class: "state-note", text: "FEMA models no building loss from natural hazards here." }));
  }
  parts.push(hazards.section);

  // 4: the claims sentences.
  const text = h("div", { class: "detail-text" }, h("p", { class: "detail-headline", text: s.claims }));
  if (s.nonres) text.append(h("p", { class: "detail-rank", text: s.nonres }));
  parts.push(text);

  // 5: paid each year. A county with no figures has no chart.
  const opts = claimsRows(s.c, meta);
  if (opts) {
    const paid = exhibit(
      "detail-paid",
      `Flood insurance paid each year, ${s.name}`,
      `Paid flood claims, ${from} to ${to}, in ${meta.dollar_year} dollars.${opts.markYear === null ? "" : " The largest year is marked."}`,
      line("claims"),
    );
    const mark = opts.markYear === null ? (Math.max(...opts.values) === 0 ? "No claims were paid." : "") : `The largest year, ${opts.markYear}, paid ${money(Math.max(...opts.values))}.`;
    draws.push(() => bars.draw(paid.box, { ...opts, label: `Flood insurance paid each year in ${s.place}, ${from} to ${to}, in ${meta.dollar_year} dollars. ${mark}` }, { animate: false }));
    parts.push(paid.section);
  }

  // 6: the closing line.
  parts.push(h("p", { class: "state-note detail-closing", text: CLOSING }));

  el.replaceChildren(...parts);
  for (const run of draws) run();
  return heading;
}

// Close the detail.
export function clear(el) {
  el.hidden = true;
  el.replaceChildren();
}
