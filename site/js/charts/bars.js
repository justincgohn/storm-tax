// Vertical bars, one per year, with one year marked and labeled. Used for
// flood insurance paid each year. D3 is a global from vendor/. Pure helpers are
// tested in tests/charts.test.mjs.

import { motionMs, observeResize, textWidth, chartSvg } from "./common.js";

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// The index of the year to mark, or -1 when there is none: no markYear, the
// year is not in the list, or its value is not above 0.
export function markIndex(years, values, markYear) {
  if (markYear === null || markYear === undefined) return -1;
  const i = years.indexOf(markYear);
  return i >= 0 && isNum(values[i]) && values[i] > 0 ? i : -1;
}

const trim = (x) => String(Number(x.toFixed(1)));

// A dollar amount for an axis: "$0", "$500k", "$1.5M", "$2B".
export function dollarTick(v) {
  const size = Math.abs(v);
  if (size >= 1e9) return `$${trim(size / 1e9)}B`;
  if (size >= 1e6) return `$${trim(size / 1e6)}M`;
  if (size >= 1e3) return `$${trim(size / 1e3)}k`;
  return `$${Math.round(size)}`;
}

// The top of the value scale: the largest value, or 1 when all are 0.
export function topValue(values) {
  const top = values.reduce((a, v) => (isNum(v) && v > a ? v : a), 0);
  return top > 0 ? top : 1;
}

// Years to label on the axis: every `every` years from the first, and the last
// year when it is not too close to the one before.
export function yearTicks(years, every) {
  const ticks = years.filter((y, i) => i % every === 0);
  const last = years[years.length - 1];
  if (ticks.length && last - ticks[ticks.length - 1] >= every / 2) ticks.push(last);
  return ticks;
}

/**
 * draw(el, {years, values, markYear, format, label}, {animate})
 * years and values are aligned. markYear is drawn in the accent color with its
 * value above it, written by format(value). label is one sentence for screen
 * readers.
 */
export function draw(el, opts, { animate = true } = {}) {
  if (!opts) return;
  const d3 = globalThis.d3;
  el.__chartOpts = opts;
  observeResize(el, () => {
    if (el.__chartOpts) draw(el, el.__chartOpts, { animate: false });
  });

  const { years, values } = opts;
  const format = opts.format || String;
  const width = Math.max(280, Math.floor(el.clientWidth || 640));
  const narrow = width < 520;
  const height = Math.round(Math.max(220, Math.min(320, width * 0.42)));
  const margin = { top: 28, right: 14, bottom: 26, left: narrow ? 48 : 54 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const x = d3.scaleBand().domain(years).range([0, plotW]).paddingInner(0.2).paddingOuter(0.1);
  const y = d3.scaleLinear().domain([0, topValue(values)]).nice(4).range([plotH, 0]);
  const mark = markIndex(years, values, opts.markYear);
  const flat = !values.some((v) => isNum(v) && v > 0);

  el.setAttribute("role", "img");
  if (opts.label) el.setAttribute("aria-label", opts.label);

  const { svg, first } = chartSvg(el, "bars", ["grid", "bars", "x axis", "mark"]);
  svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.select("g.plot").attr("transform", `translate(${margin.left},${margin.top})`);
  const ms = animate && !first ? motionMs() : 0;
  const t = svg.transition().duration(ms).ease(d3.easeCubicOut);

  g.select("g.grid")
    .call(d3.axisLeft(y).tickValues(flat ? [0] : y.ticks(4)).tickSize(-plotW).tickPadding(6).tickFormat(dollarTick))
    .call((sel) => sel.select(".domain").remove());

  const shown = yearTicks(years, narrow ? 10 : 5);
  g.select("g.x").attr("transform", `translate(0,${plotH})`)
    .call(d3.axisBottom(x).tickValues(shown).tickFormat(String).tickSizeOuter(0).tickPadding(6));

  const data = years.map((year, i) => ({ year, v: isNum(values[i]) ? values[i] : 0, marked: i === mark }));
  g.select("g.bars").selectAll("rect").data(data, (d) => d.year).join("rect")
    .attr("class", (d) => (d.marked ? "bar-fill bar-mark" : "bar-fill"))
    .attr("x", (d) => x(d.year)).attr("width", x.bandwidth())
    .transition(t).attr("y", (d) => y(d.v)).attr("height", (d) => plotH - y(d.v));

  const text = mark >= 0 ? `${years[mark]}: ${format(values[mark])}` : "";
  const half = textWidth(text, 12) / 2;
  const cx = mark >= 0 ? x(years[mark]) + x.bandwidth() / 2 : 0;
  g.select("g.mark").selectAll("text").data(mark >= 0 ? [text] : []).join("text")
    .attr("class", "label-strong")
    .attr("text-anchor", "middle")
    .attr("x", Math.min(plotW + margin.right - half, Math.max(half - margin.left, cx)))
    .attr("y", Math.max(-10, y(values[mark >= 0 ? mark : 0]) - 6))
    .text((s) => s);
  if (ms === 0) d3.timerFlush();
}
