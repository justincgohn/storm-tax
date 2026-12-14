import { test } from "node:test";
import assert from "node:assert/strict";
import * as format from "../js/format.js";

test("money: exact under $1,000", () => {
  assert.equal(format.money(760), "$760");
  assert.equal(format.money(0), "$0");
  assert.equal(format.money(999), "$999");
});

test("money: two significant figures from $1,000", () => {
  assert.equal(format.money(124_551_168), "$120 million");
  assert.equal(format.money(4_100_000), "$4.1 million");
  assert.equal(format.money(263_400), "$260,000");
  assert.equal(format.money(105_500_000_000), "$110 billion");
  assert.equal(format.money(1_000), "$1,000");
  assert.equal(format.money(8_300_000_000), "$8.3 billion");
});

test("money reads the unit after rounding and never ends in .0", () => {
  assert.equal(format.money(999_999), "$1 million");
  assert.equal(format.money(999_999_999), "$1 billion");
  assert.equal(format.money(2_000_000), "$2 million");
  for (const n of [0, 5, 999, 1000, 99_999, 1_000_000, 2_000_000, 3_000_000_000]) {
    assert.doesNotMatch(format.money(n), /\.0\b|-0|NaN/, String(n));
  }
});

test("rate: whole dollars under $1,000, two significant figures after", () => {
  assert.equal(format.rate(760.7), "$761");
  assert.equal(format.rate(1900.87), "$1,900");
  assert.equal(format.rate(1650.6), "$1,700");
  assert.equal(format.rate(999.4), "$999");
  assert.equal(format.rate(0), "$0");
});

test("share: whole numbers, under 1% for a small real share", () => {
  assert.equal(format.share(0.4), "under 1%");
  assert.equal(format.share(41.2), "41%");
  assert.equal(format.share(0), "0%");
  assert.equal(format.share(1), "1%");
  assert.equal(format.share(99.6), "over 99%");
  assert.equal(format.share(99.9), "over 99%");
  assert.equal(format.share(99.5), "over 99%");
  assert.equal(format.share(99.4), "over 99%");
  assert.equal(format.share(99), "99%");
  assert.equal(format.share(100), "100%");
});

test("whole adds commas", () => {
  assert.equal(format.whole(110195), "110,195");
  assert.equal(format.whole(1207), "1,207");
});

test("longDate", () => {
  assert.equal(format.longDate("2026-12-13"), "December 13, 2026");
  assert.equal(format.longDate("2026-11-15"), "November 15, 2026");
  assert.throws(() => format.longDate("12/13/2026"), RangeError);
});
