import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modeledSentence, claimsSentence, nonresSentence } from "../js/rules.js";
import { keyFigures, summary, claimsRows } from "../js/detail.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8"));
const meta = { ...fx("meta.json"), notes: { connecticut_paid: 454_500_000 } };
const counties = fx("counties.json");

const years30 = (fill) => Array.from({ length: 30 }, (_, i) => fill(i));
const place = "Chester County, PA";

test("modeled sentence", () => {
  const m = { loss: 124_551_168, value: 16_372_000_000, rate: 760.7, d: 5 };
  assert.equal(
    modeledSentence(place, m),
    "FEMA models $120 million a year of damage to buildings in Chester County, PA, from natural hazards: $761 for every $1 million of building value. That is higher than about 50% of counties.",
  );
});

test("modeled sentence uses the tenth phrases at the ends", () => {
  const base = { loss: 5_000_000, rate: 3500 };
  assert.match(modeledSentence(place, { ...base, d: 9 }), /That is among the highest tenth of counties\.$/);
  assert.match(modeledSentence(place, { ...base, d: 0 }), /That is among the lowest tenth of counties\.$/);
});

test("claims sentence, normal", () => {
  const y = years30((i) => (i === 15 ? 3_200_000 : 150_000));
  const total = y.reduce((a, b) => a + b, 0);
  const c = { y, n: 1207, avg: total / 30, rate: 70.9, ly: 2011, ls: 41.2, nr: 9.8, k: 2 };
  const text = claimsSentence(place, c, meta);
  assert.match(text, /^Flood insurance paid \$7\.\d million here from 1996 to 2025 in 2025 dollars, about \$2\d0,000 a year\./);
  assert.match(text, /The largest year, 2011, was 41% of it\.$/);
});

test("largest year share in sentence", () => {
  const y = years30((i) => (i === 16 ? 9_000_000 : 10_000));
  const c = { y, n: 400, avg: 300_000, rate: 50, ly: 2012, ls: 96.8, nr: 5, k: 2 };
  assert.match(claimsSentence(place, c, meta), /The largest year, 2012, was 97% of it\.$/);
});

test("claims sentence for too few", () => {
  const y = years30((i) => (i === 3 ? 40_000 : 0));
  const c = { y, n: 3, avg: 1333, rate: 0.2, ly: 1999, ls: 100, nr: 0, k: "few" };
  const text = claimsSentence(place, c, meta);
  assert.equal(
    text,
    "Flood insurance paid $40,000 here from 1996 to 2025 in 2025 dollars, on 3 paid claims. Too few claims were paid here to compare with other counties.",
  );
  assert.ok(!/a year|rate|largest/i.test(text));
  assert.equal(nonresSentence(c), "");
});

test("claims sentence at 49 and 50 claims", () => {
  const y = years30(() => 1000);
  const base = { y, avg: 1000, rate: 3, ly: 1996, ls: 3.3, nr: 10 };
  assert.match(claimsSentence(place, { ...base, n: 49, k: "few" }, meta), /Too few claims/);
  assert.doesNotMatch(claimsSentence(place, { ...base, n: 50, k: 0 }, meta), /Too few/);
});

test("claims sentence for no claims", () => {
  const c = counties["48301"].c;
  assert.equal(claimsSentence("Loving County, TX", c, meta), "No flood insurance claims were paid here from 1996 to 2025.");
  assert.equal(nonresSentence(c), "");
});

test("claims sentence for connecticut", () => {
  assert.equal(
    claimsSentence("Capitol Planning Region, CT", { na: "connecticut" }, meta),
    "Connecticut's flood claims use its old counties, which do not fit the planning regions. Statewide, flood insurance paid $450 million in 2025 dollars from 1996 to 2025.",
  );
});

test("claims sentence for alaska_split", () => {
  const text = claimsSentence("Chugach Census Area, AK", { na: "alaska_split" }, meta);
  assert.match(text, /not available/);
  assert.match(text, /cannot be assigned/);
  assert.ok(!/NaN|undefined|\u2014/.test(text));
});

test("nonresSentence", () => {
  assert.equal(nonresSentence({ n: 1207, nr: 9.8, k: 2 }), "Non-residential buildings received 10% of the dollars paid.");
  assert.equal(nonresSentence({ n: 900, nr: 0.4, k: 1 }), "Non-residential buildings received under 1% of the dollars paid.");
  assert.equal(nonresSentence({ na: "connecticut" }), "");
});

test("keyFigures labels and values", () => {
  const figs = keyFigures({ loss: 124_551_168, value: 16_372_000_000, rate: 760.7, hz: [100_000, 200_000] }, meta);
  assert.deepEqual(figs.map((f) => f.label), ["Building loss a year", "Building value", "Per $1 million", "Top hazard"]);
  assert.deepEqual(figs.map((f) => f.value), ["$120 million", "$16 billion", "$761", "Hurricane"]);
});

test("keyFigures top hazard is None when there is no loss", () => {
  const figs = keyFigures({ loss: 0, value: 1_000_000, rate: 0, hz: [0, 0] }, meta);
  assert.equal(figs[3].value, "None");
});

test("summary for the fixture counties has no NaN or undefined", () => {
  for (const fips of Object.keys(counties)) {
    const s = summary({ fips, meta, counties });
    const all = [s.modeled, s.claims, s.nonres].join(" ");
    assert.ok(!/NaN|undefined|\u2014/.test(all), `${fips}: ${all}`);
  }
});

test("summary for Connecticut keeps the modeled view", () => {
  const s = summary({ fips: "09110", meta, counties });
  assert.match(s.modeled, /^FEMA models \$5 million a year/);
  assert.match(s.claims, /^Connecticut's flood claims/);
  assert.equal(s.nonres, "");
});

test("claimsRows: a county with too few claims has no marked year", () => {
  const y = Array(30).fill(0);
  y[3] = 500;
  const r = claimsRows({ n: 12, y, ly: 1999, ls: 100, k: "few" }, meta);
  assert.equal(r.markYear, null);
});

test("claimsSentence: a largest year of 99.9 percent never reads 100%", () => {
  const y = Array(30).fill(1);
  y[0] = 1000;
  const text = claimsSentence("Tucker County, WV", { n: 400, y, ly: 1996, ls: 99.9, k: 2, rate: 5 }, meta);
  assert.ok(!text.includes("100%"), text);
  assert.match(text, /over 99%/);
});

test("claimsRows: no claims has all zeros and no mark", () => {
  const r = claimsRows(counties["48301"].c, meta);
  assert.equal(r.values.length, 30);
  assert.equal(r.markYear, null);
  assert.equal(claimsRows({ na: "connecticut" }, meta), null);
});
