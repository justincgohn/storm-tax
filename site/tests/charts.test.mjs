import { test } from "node:test";
import assert from "node:assert/strict";
import { countTick, printWidth } from "../js/charts/common.js";
import { markIndex, topValue, dollarTick, yearTicks as barTicks } from "../js/charts/bars.js";
import { rowText, describe } from "../js/charts/hbars.js";
import { lineSeries, endPoints, yearTicks, monthName } from "../js/charts/lines.js";

const YEARS = Array.from({ length: 30 }, (_, i) => 1996 + i);

test("common helpers", () => {
  assert.equal(countTick(1500), "1.5k");
  assert.equal(printWidth(500, 1000), 350);
});

test("bars: markIndex finds the largest year", () => {
  const v = YEARS.map((y) => (y === 2005 ? 99 : 10));
  assert.equal(markIndex(YEARS, v, 2005), 9);
  assert.equal(markIndex(YEARS, v, null), -1);
  assert.equal(markIndex(YEARS, v, 2040), -1);
  assert.equal(markIndex(YEARS, new Array(30).fill(0), 2005), -1);
});

test("bars: topValue is 1 when all values are 0", () => {
  assert.equal(topValue([0, 0]), 1);
  assert.equal(topValue([3, 9, 4]), 9);
});

test("bars: yearTicks starts at the first year", () => {
  assert.deepEqual(barTicks(YEARS, 5), [1996, 2001, 2006, 2011, 2016, 2021, 2025]);
  assert.deepEqual(barTicks([1996, 1997, 1998], 5), [1996]);
});

test("hbars: row text gives dollars and share", () => {
  assert.equal(rowText({ label: "Flood", value: 4_100_000, share: 41.2 }), "$4.1 million, 41%");
  assert.equal(rowText({ label: "Other hazards", value: 90_000, share: 0.4 }), "$90,000, under 1%");
  assert.match(describe([{ label: "Flood", value: 760, share: 100 }], "Loss"), /Flood \$760, 100%/);
});

const months = ["1998-06", "1998-07", "1998-08"];
const labels = { commercial: "Commercial", homeowners: "Homeowners", cpi: "CPI" };
const series = { commercial: [100, 101, 102.5], homeowners: [100, 99, 98], cpi: [100, 100.1, 100.3] };

test("lines: every line ends at the last month", () => {
  const ends = endPoints(months, lineSeries(months, series, labels));
  assert.deepEqual(ends.map((e) => e.month), ["1998-08", "1998-08", "1998-08"]);
  assert.deepEqual(ends.map((e) => e.value), [102.5, 98, 100.3]);
  assert.deepEqual(ends.map((e) => e.key), ["commercial", "homeowners", "cpi"]);
});

test("lines: a series that does not match the months fails", () => {
  assert.throws(() => lineSeries(months, { commercial: [1] }, { commercial: "C" }), /does not match/);
});

test("lines: yearTicks are the Junes every N years", () => {
  const all = [];
  for (let y = 1998; y <= 2026; y += 1) for (let m = 1; m <= 12; m += 1) if (y > 1998 || m >= 6) all.push(`${y}-${String(m).padStart(2, "0")}`);
  const t = yearTicks(all, 5);
  assert.deepEqual(t.map((d) => d.year), [1998, 2003, 2008, 2013, 2018, 2023]);
  assert.equal(all[t[0].index], "1998-06");
  assert.equal(monthName("2026-06"), "June 2026");
});

test("bars: dollarTick for the axis", () => {
  assert.equal(dollarTick(0), "$0");
  assert.equal(dollarTick(500_000), "$500k");
  assert.equal(dollarTick(1_500_000), "$1.5M");
  assert.equal(dollarTick(30_000_000_000), "$30B");
});
