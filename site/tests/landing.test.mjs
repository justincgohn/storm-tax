import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { windowYears, hazardData, paidData, priceData, paidLabel, priceLabel, PRICE_TITLE } from "../js/landing.js";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8"));
const meta = fx("meta.json");
const national = fx("national.json");

test("the price chart title says it is national and not a county cost", () => {
  assert.equal(PRICE_TITLE, "Insurance prices, national. Not a cost for any county.");
});

test("windowYears runs 1996 to 2025", () => {
  const y = windowYears(meta);
  assert.equal(y.length, 30);
  assert.equal(y[0], 1996);
  assert.equal(y[29], 2025);
});

test("hazardData labels the hazards in meta order", () => {
  const rows = hazardData({ modeled: { hz: [100, 300] } }, meta);
  assert.deepEqual(rows.map((r) => r.label), ["Hurricane", "Coastal Flooding"]);
});

test("paidData marks the largest year and checks the length", () => {
  const p = paidData(national, meta);
  assert.equal(p.years.length, p.values.length);
  assert.equal(p.markYear, 2005);
  assert.equal(p.format(4_100_000), "$4.1 million");
  assert.throws(() => paidData({ claims: { y: [1, 2], ly: null } }, meta), /Expected 30/);
});

test("paidLabel has no largest-year clause when no year paid", () => {
  const n = { claims: { y: new Array(30).fill(0), ly: null } };
  assert.doesNotMatch(paidLabel(n, meta), /largest/);
  assert.match(paidLabel({ claims: { y: [...new Array(29).fill(0), 7_000_000], ly: 2025 } }, meta), /2025, paid \$7 million/);
});

test("priceData and priceLabel", () => {
  const p = priceData(national);
  assert.equal(p.months.length, p.series.commercial.length);
  assert.match(priceLabel(national), /^Insurance prices, national\. Not a cost for any county\./);
  assert.match(priceLabel(national), /July 1998/);
});

test("the arrival view writes the source lines under each exhibit", () => {
  const src = readFileSync(new URL("../js/landing.js", import.meta.url), "utf8");
  for (const v of ["modeled", "claims", "prices"]) assert.match(src, new RegExp(`line\\("${v}"\\)`));
});
