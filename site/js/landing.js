// The arrival view: the national lede, the county search and the three U.S.
// exhibits (loss by hazard, flood insurance paid each year, insurance prices).
//
// The data shaping is pure and tested in tests/landing.test.mjs. arrive() needs
// a DOM and D3. Nothing here keeps the selection or writes the URL: a pick in
// the search calls onSelect(fips), and the page (main.js, Task 10) decides the
// rest. The map and the view switch are drawn by map.js.

import { money } from "./format.js";
import { line } from "./cite.js";
import { nationalLede, hazardRows } from "./rules.js";
import { mountSearch } from "./search.js";
import * as hbars from "./charts/hbars.js";
import * as bars from "./charts/bars.js";
import * as lines from "./charts/lines.js";

export const PRICE_TITLE = "Insurance prices, national. Not a cost for any county.";
export const PRICE_LABELS = {
  commercial: "Commercial insurance",
  homeowners: "Homeowners insurance",
  cpi: "All consumer prices",
};

// The years of the claims window, first to last: [1996, ..., 2025].
export function windowYears(meta) {
  const [from, to] = meta.window;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

// Rows for the by-hazard bars, from national.json.
export function hazardData(national, meta) {
  return hazardRows(national.modeled.hz, meta.hazards.map((x) => x.label));
}

// Options for bars.draw: paid each year, the largest year marked.
export function paidData(national, meta) {
  const c = national.claims;
  const years = windowYears(meta);
  if (c.y.length !== years.length) throw new Error(`Expected ${years.length} yearly values, got ${c.y.length}`);
  return { years, values: c.y, markYear: c.ly, format: money };
}

// Options for lines.draw: the three price indexes.
export function priceData(national) {
  const p = national.prices;
  return { months: p.months, series: p.series, labels: PRICE_LABELS };
}

// Screen reader sentences for the charts.
export function paidLabel(national, meta) {
  const [from, to] = meta.window;
  const c = national.claims;
  const top = c.ly === null ? "" : ` The largest year, ${c.ly}, paid ${money(Math.max(...c.y))}.`;
  return `Flood insurance paid each year, ${from} to ${to}, in ${meta.dollar_year} dollars.${top}`;
}

export function priceLabel(national) {
  const p = national.prices;
  const last = p.months.length - 1;
  const ends = Object.keys(PRICE_LABELS)
    .map((k) => `${PRICE_LABELS[k]} ${p.series[k][last].toFixed(1)}`)
    .join(", ");
  return `${PRICE_TITLE} Indexes with ${lines.monthName(p.months[0])} at 100. At ${lines.monthName(p.months[last])}: ${ends}.`;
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

// An exhibit: title, dek, a chart box and a source line.
function exhibit(id, title, dek, source) {
  const box = h("div", { class: "chart-box" });
  const section = h(
    "section",
    { class: "exhibit", "aria-labelledby": id },
    h("h2", { class: "exhibit-title", id, text: title }),
    h("p", { class: "dek", text: dek }),
    box,
    h("p", { class: "source-line", text: source }),
  );
  return { section, box };
}

// Fill the arrival view.
//   els: {lede, search, exhibits}  the lede paragraph, the search input and the
//        element that takes the three exhibits
//   data: {meta, national, aliases}
//   onSelect(fips): a county was picked in the search
// Returns {search} with search.setValue(text) for a pick made on the map.
export function arrive(els, { meta, national, aliases, onSelect }) {
  els.lede.textContent = nationalLede(national, meta);
  const search = mountSearch(els.search, { names: meta.names, aliases, onSelect });

  const [from, to] = meta.window;
  const hazard = exhibit(
    "exhibit-hazards",
    "Modeled building loss by hazard, U.S.",
    "Dollars a year, with each hazard's share of the total. Hazards under 1% are grouped.",
    line("modeled"),
  );
  const paid = exhibit(
    "exhibit-paid",
    "Flood insurance paid each year, U.S.",
    `Paid flood claims, ${from} to ${to}, in ${meta.dollar_year} dollars. The largest year is marked.`,
    line("claims"),
  );
  const prices = exhibit(
    "exhibit-prices",
    PRICE_TITLE,
    `Producer price indexes for commercial and homeowners insurance, and consumer prices. Each is set to 100 in ${lines.monthName(national.prices.months[0])}.`,
    line("prices"),
  );
  els.exhibits.replaceChildren(hazard.section, paid.section, prices.section);

  const rows = hazardData(national, meta);
  hbars.draw(hazard.box, rows, { label: hbarsLabel(rows) });
  bars.draw(paid.box, { ...paidData(national, meta), label: paidLabel(national, meta) });
  lines.draw(prices.box, { ...priceData(national), label: priceLabel(national) });
  return { search };
}

function hbarsLabel(rows) {
  return `Modeled building loss by hazard, U.S.: ${rows.map((r) => `${r.label} ${money(r.value)}`).join("; ")}.`;
}
