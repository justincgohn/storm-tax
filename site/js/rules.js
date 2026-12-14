// Rules that write sentences and shape rows from the data. Pure functions.
// This file holds the national lede, the by-hazard rows and the county
// sentences.

import { money, rate, share, whole } from "./format.js";
import { decilePhrase } from "./measure.js";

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

// ---------- County sentences ----------

// "FEMA models $120 million a year of damage to buildings in Chester County,
// PA, from natural hazards: $761 for every $1 million of building value. That
// is higher than about 50% of counties." m is a county's modeled block.
export function modeledSentence(place, m) {
  return (
    `FEMA models ${money(m.loss)} a year of damage to buildings in ${place}, from natural hazards: ` +
    `${rate(m.rate)} for every $1 million of building value. That is ${decilePhrase(m.d)}.`
  );
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// The claims sentence for one county. c is the county's claims block: a normal
// block, or {na: "connecticut" | "alaska_split"}. A county with 1 to 49 paid
// claims gets the dollars and the count but never a rate.
export function claimsSentence(place, c, meta) {
  const [from, to] = meta.window;
  const span = `from ${from} to ${to}`;
  if (c.na === "connecticut") {
    return (
      "Connecticut's flood claims use its old counties, which do not fit the planning regions. " +
      `Statewide, flood insurance paid ${money(meta.notes.connecticut_paid)} in 2025 dollars ${span}.`
    );
  }
  if (c.na === "alaska_split") {
    return (
      `Flood claims are not available for ${place}. Alaska split this area from an older census area, ` +
      "and claims filed under the old code cannot be assigned to the new areas."
    );
  }
  if (c.na) return "Flood claims are not available for this county.";
  if (c.n === 0) return `No flood insurance claims were paid here ${span}.`;
  const paid = `Flood insurance paid ${money(sum(c.y))} here ${span} in ${meta.dollar_year} dollars`;
  if (c.n < meta.too_few) {
    const claims = c.n === 1 ? "1 paid claim" : `${whole(c.n)} paid claims`;
    return `${paid}, on ${claims}. Too few claims were paid here to compare with other counties.`;
  }
  const top = c.ly === null ? "" : ` The largest year, ${c.ly}, was ${share(c.ls)} of it.`;
  return `${paid}, about ${money(c.avg)} a year.${top}`;
}

// The second claims sentence: the non-residential share of dollars paid. Empty
// when the county has no claims, too few, or no figures.
export function nonresSentence(c) {
  if (!c || c.na || c.k === "none" || c.k === "few" || c.nr === null || c.nr === undefined) return "";
  return `Non-residential buildings received ${share(c.nr)} of the dollars paid.`;
}
