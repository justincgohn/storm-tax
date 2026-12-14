// Rules that write sentences and shape rows from the data. Pure functions.
// Task 9 adds the county sentences; this file holds the national lede and the
// by-hazard rows.

import { money, rate } from "./format.js";

// The national lede from national.json and meta.json:
// "FEMA models about $110 billion a year of damage to U.S. buildings from 18
// natural hazards, about $1,500 for every $1 million of building value. Flood
// insurance paid about $5.1 billion a year from 1996 to 2025, in 2025 dollars."
export function nationalLede(national, meta) {
  const m = national.modeled;
  const [from, to] = meta.window;
  const hazards = meta.hazards.length;
  const modeled =
    `FEMA models about ${money(m.loss)} a year of damage to U.S. buildings from ${hazards} natural ${hazards === 1 ? "hazard" : "hazards"}, ` +
    `about ${rate(m.rate)} for every $1 million of building value.`;
  const paid = `Flood insurance paid about ${money(national.claims.avg)} a year from ${from} to ${to}, in ${meta.dollar_year} dollars.`;
  return `${modeled} ${paid}`;
}

export const OTHER_LABEL = "Other hazards";

// Rows for a by-hazard bar chart. hz: loss per hazard, aligned with labels.
// Largest first. A hazard under floorPct of the total joins "Other hazards",
// which comes last. Hazards with no loss are dropped. One small hazard keeps
// its own name: "Other hazards" always means two or more. Each row is
// {label, value, share}; share is a percent of the total, not rounded.
export function hazardRows(hz, labels, floorPct = 1) {
  const total = hz.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return [];
  const rows = hz
    .map((value, i) => ({ label: labels[i], value, share: (value / total) * 100 }))
    .filter((r) => r.value > 0);
  const big = rows.filter((r) => r.share >= floorPct);
  const small = rows.filter((r) => r.share < floorPct);
  big.sort((a, b) => b.value - a.value);
  if (small.length < 2) return [...big, ...small].sort((a, b) => b.value - a.value);
  const value = small.reduce((a, r) => a + r.value, 0);
  return [...big, { label: OTHER_LABEL, value, share: (value / total) * 100 }];
}
