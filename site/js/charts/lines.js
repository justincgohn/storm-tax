// Price lines: each series indexed to its first month, drawn together with a
// label at the end of each line. Used for the national insurance price
// indexes. D3 is a global from vendor/. Pure helpers are tested in
// tests/charts.test.mjs.

import { motionMs, observeResize, textWidth, spreadLabels, chartSvg } from "./common.js";

// [{key, label, values}] in the order of `labels`' keys, aligned with months.
export function lineSeries(months, series, labels) {
  return Object.keys(labels).map((key) => {
    const values = series[key];
    if (!values || values.length !== months.length) throw new Error(`Series ${key} does not match the months`);
    return { key, label: labels[key], values };
  });
}

// Each line's last point: [{key, label, month, value}]. Every line ends at the
// last month.
export function endPoints(months, list) {
  const month = months[months.length - 1];
  return list.map((s) => ({ key: s.key, label: s.label, month, value: s.values[s.values.length - 1] }));
}

// Axis month labels: the June of every `every` years, as {index, year}.
export function yearTicks(months, every) {
  const out = [];
  months.forEach((m, i) => {
    const [year, month] = m.split("-").map(Number);
    if (month === 6 && (year - 1998) % every === 0) out.push({ index: i, year });
  });
  return out;
}

// "June 2026" from "2026-06".
export function monthName(m) {
  const [year, month] = m.split("-").map(Number);
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${names[month - 1]} ${year}`;
}

/**
 * draw(el, {months, series, labels, label}, {animate})
 * months: ["1998-06", ...]. series: {key: values}. labels: {key: text}, in the
 * order to draw. label is one sentence for screen readers.
 */
export function draw(el, opts, { animate = true } = {}) {
  if (!opts) return;
  const d3 = globalThis.d3;
  el.__chartOpts = opts;
  observeResize(el, () => {
    if (el.__chartOpts) draw(el, el.__chartOpts, { animate: false });
  });

  const { months } = opts;
  const list = lineSeries(months, opts.series, opts.labels);
  const width = Math.max(280, Math.floor(el.clientWidth || 640));
  const narrow = width < 520;
  const widest = list.reduce((a, s) => Math.max(a, textWidth(s.label, 12)), 0);
  const right = narrow ? 14 : Math.min(Math.ceil(widest) + 14, Math.floor(width * 0.34));
  // On a narrow screen the labels become a key above the plot.
  const keyH = narrow ? list.length * 16 + 6 : 0;
  const margin = { top: 16 + keyH, right, bottom: 26, left: 40 };
  const height = Math.round(Math.max(240, Math.min(340, width * 0.45))) + keyH;
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const x = d3.scaleLinear().domain([0, months.length - 1]).range([0, plotW]);
  const top = Math.max(...list.flatMap((s) => s.values), 100);
  const y = d3.scaleLinear().domain([0, top * 1.05]).nice(5).range([plotH, 0]);

  el.setAttribute("role", "img");
  if (opts.label) el.setAttribute("aria-label", opts.label);

  const { svg, first } = chartSvg(el, "lines", ["grid", "x axis", "lines", "ends"]);
  svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.select("g.plot").attr("transform", `translate(${margin.left},${margin.top})`);
  const ms = animate && !first ? motionMs() : 0;
  const t = svg.transition().duration(ms).ease(d3.easeCubicOut);

  g.select("g.grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-plotW).tickPadding(6).tickFormat(String))
    .call((sel) => sel.select(".domain").remove());

  const ticks = yearTicks(months, narrow ? 10 : 5);
  g.select("g.x").attr("transform", `translate(0,${plotH})`)
    .call(d3.axisBottom(x).tickValues(ticks.map((d) => d.index)).tickFormat((i) => months[i].slice(0, 4)).tickSizeOuter(0).tickPadding(6));

  const line = d3.line().x((_, i) => x(i)).y((v) => y(v));
  g.select("g.lines").selectAll("path").data(list, (d) => d.key).join("path")
    .attr("class", (d, k) => `price-line s${k}`)
    .transition(t).attr("d", (d) => line(d.values));

  const ends = endPoints(months, list).map((e, k) => ({ ...e, k, y: y(e.value) }));
  const ends2 = narrow ? [] : spreadLabels(ends.map((e) => ({ ...e })), 14, 0, plotH);
  g.select("g.ends").selectAll("text").data(ends2, (d) => d.key).join("text")
    .attr("class", (d) => `label price-end s${d.k}`).attr("x", plotW + 6).attr("y", (d) => d.y + 4).text((d) => d.label);

  const keyRows = narrow ? list.map((s, k) => ({ k, label: s.label })) : [];
  const keyG = svg.selectAll("g.price-key").data(keyRows, (d) => d.k).join((enter) => {
    const r = enter.append("g").attr("class", "price-key");
    r.append("line").attr("x1", 0).attr("x2", 22).attr("y1", 0).attr("y2", 0);
    r.append("text").attr("x", 28).attr("y", 4);
    return r;
  });
  keyG.attr("transform", (d) => `translate(${margin.left},${12 + d.k * 16})`);
  keyG.select("line").attr("class", (d) => `price-line s${d.k}`);
  keyG.select("text").attr("class", (d) => `label price-end s${d.k}`).text((d) => d.label);
  if (ms === 0) d3.timerFlush();
}
