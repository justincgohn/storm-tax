import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nationalLede, hazardRows } from "../js/rules.js";

const meta = {
  window: [1996, 2025],
  dollar_year: 2025,
  hazards: Array.from({ length: 18 }, (_, i) => ({ code: `H${i}`, label: `Hazard ${i}` })),
};
const national = {
  modeled: { loss: 110_400_000_000, value: 73_000_000_000_000, rate: 1512.3 },
  claims: { avg: 5_140_000_000 },
};

test("nationalLede reads the figures", () => {
  assert.equal(
    nationalLede(national, meta),
    "FEMA models about $110 billion a year of damage to U.S. buildings from 18 natural hazards, about $1,500 for every $1 million of building value. Flood insurance paid about $5.1 billion a year from 1996 to 2025, in 2025 dollars.",
  );
});

test("nationalLede from the fixtures has no NaN and no em dash", () => {
  const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8"));
  const text = nationalLede(fx("national.json"), fx("meta.json"));
  assert.ok(!/NaN|undefined|\u2014/.test(text), text);
  assert.match(text, /from 2 natural hazards/);
});

const labels = ["Hurricane", "Flood", "Tornado", "Hail", "Wildfire", "Drought"];

test("hazardRows: largest first, under 1% grouped, zeros dropped", () => {
  const rows = hazardRows([5000, 9000, 0, 40, 30, 20], labels);
  assert.deepEqual(rows.map((r) => r.label), ["Flood", "Hurricane", "Other hazards"]);
  const other = rows[2];
  assert.equal(other.value, 90);
  assert.ok(Math.abs(rows.reduce((a, r) => a + r.share, 0) - 100) < 1e-9);
  assert.ok(Math.abs(rows[0].share - (9000 / 14090) * 100) < 1e-9);
});

test("hazardRows: one small hazard keeps its own name", () => {
  const rows = hazardRows([5000, 9000, 0, 40, 0, 0], labels);
  assert.deepEqual(rows.map((r) => r.label), ["Flood", "Hurricane", "Hail"]);
  assert.ok(!rows.some((r) => r.label === "Other hazards"));
});

test("hazardRows: a share of exactly the floor stays on its own", () => {
  const rows = hazardRows([99, 1], ["A", "B"]);
  assert.deepEqual(rows.map((r) => r.label), ["A", "B"]);
});

test("hazardRows: nothing to show", () => {
  assert.deepEqual(hazardRows([0, 0], ["A", "B"]), []);
});
