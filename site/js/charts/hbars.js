// Horizontal bars, one per row, largest first, each labeled in dollars and
// share. Used for modeled loss by hazard. D3 is a global from vendor/. Pure
// helpers are tested in tests/charts.test.mjs.

import { money, share } from "../format.js";
import { motionMs, observeResize, textWidth, chartSvg } from "./common.js";

// The text at the end of a bar: "$4.1 million, 41%".
export function rowText(row) {
  return `${money(row.value)}, ${share(row.share)}`;
}

// One sentence for screen readers.
export function describe(rows, title) {
  if (!rows.length) return `${title}: no loss.`;
  return `${title}: ${rows.map((r) => `${r.label} ${rowText(r)}`).join("; ")}.`;
}

/**
 * draw(el, rows, {animate, label})
 * rows: [{label, value, share}], already in the order to draw. `label` in the
 * options is one sentence for screen readers.
 */
export function draw(el, rows, { animate = true, label } = {}) {
  if (!rows) return;
  const d3 = globalThis.d3;
  el.__chartRows = rows;
  el.__chartLabel = label;
  observeResize(el, () => {
    if (el.__chartRows) draw(el, el.__chartRows, { animate: false, label: el.__chartLabel });
  });

  const width = Math.max(280, Math.floor(el.clientWidth || 640));
  const narrow = width < 520;
  const ROW = narrow ? 40 : 30;
  const longest = rows.reduce((a, r) => Math.max(a, textWidth(r.label)), 0);
  const valueW = rows.reduce((a, r) => Math.max(a, textWidth(rowText(r))), 0) + 8;
  // On a narrow screen the label sits above its bar so the bars keep their length.
  const labelW = narrow ? 0 : Math.min(Math.ceil(longest) + 10, Math.floor(width * 0.34));
  const margin = { top: 4, right: 4, bottom: 4, left: 0 };
  const plotW = width - margin.left - margin.right;
  const barW = Math.max(40, plotW - labelW - valueW);
  const height = margin.top + margin.bottom + Math.max(1, rows.length) * ROW;
  const top = Math.max(...rows.map((r) => r.value), 0) || 1;
  const x = d3.scaleLinear().domain([0, top]).range([0, barW]);

  el.setAttribute("role", "img");
  if (label) el.setAttribute("aria-label", label);

  const { svg, first } = chartSvg(el, "hbars", ["rows"]);
  svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.select("g.plot").attr("transform", `translate(${margin.left},${margin.top})`);
  const ms = animate && !first ? motionMs() : 0;
  const t = svg.transition().duration(ms).ease(d3.easeCubicOut);

  const row = g.select("g.rows").selectAll("g.hbar-row").data(rows, (d) => d.label).join((enter) => {
    const r = enter.append("g").attr("class", "hbar-row");
    r.append("text").attr("class", "hbar-label");
    r.append("rect").attr("class", "bar-fill").attr("height", 14);
    r.append("text").attr("class", "hbar-value");
    return r;
  });
  row.attr("transform", (_, i) => `translate(0,${i * ROW})`);
  const barY = narrow ? 20 : (ROW - 14) / 2;
  row.select(".hbar-label").attr("x", 0).attr("y", narrow ? 12 : ROW / 2 + 4).text((d) => d.label);
  row.select(".bar-fill").attr("x", labelW).attr("y", barY)
    .transition(t).attr("width", (d) => Math.max(d.value > 0 ? 1 : 0, x(d.value)));
  row.select(".hbar-value").attr("x", (d) => labelW + Math.max(1, x(d.value)) + 6).attr("y", barY + 11).text(rowText);
  if (ms === 0) d3.timerFlush();
}
