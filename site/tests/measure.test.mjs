import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as measure from "../js/measure.js";

const CASES = JSON.parse(readFileSync(new URL("../../shared/measure-cases.json", import.meta.url), "utf8"));

for (const c of CASES.class_of) {
  test(`class_of ${c.name}`, () => {
    assert.equal(measure.classOf(c.value, c.cuts), c.expected);
  });
}

for (const c of CASES.claims_class) {
  test(`claims_class ${c.name}`, () => {
    assert.equal(measure.claimsClass(c.n, c.rate), c.expected);
  });
}

for (const c of CASES.largest_year) {
  test(`largest_year ${c.name}`, () => {
    const got = measure.largestYear(c.years, c.values);
    assert.equal(got.year, c.expected.year);
    assert.equal(got.share, c.expected.share);
  });
}

for (const c of CASES.decile) {
  test(`decile ${c.name}`, () => {
    assert.deepEqual(measure.deciles(c.rates), c.expected);
  });
}

for (const c of CASES.round) {
  test(`round ${c.name}`, () => {
    const fn = { round0: measure.round0, round1: measure.round1, round2: measure.round2 }[c.fn];
    assert.ok(fn, c.fn);
    assert.equal(fn(c.value), c.expected);
  });
}

test("rounding is half up, not Math.round on a scaled value", () => {
  assert.equal(measure.round1(1.15), 1.2);
  assert.equal(measure.round1(6.25), 6.3);
  assert.equal(measure.round1(93.75), 93.8);
  assert.equal(measure.round2(760.625), 760.63);
  assert.equal(measure.round0(2.5), 3);
});

test("claimsClass needs a rate from 50 claims", () => {
  assert.throws(() => measure.claimsClass(50, null));
  assert.equal(measure.claimsClass(49, null), "few");
});

test("labels and cuts match the plan", () => {
  assert.deepEqual(measure.MODELED_LABELS, ["Under $1,000", "$1,000 to $1,500", "$1,500 to $2,000", "$2,000 to $3,000", "$3,000 and over"]);
  assert.deepEqual(measure.CLAIMS_LABELS, ["Under $5", "$5 to $25", "$25 to $100", "$100 to $500", "$500 and over"]);
  assert.deepEqual(measure.MODELED_CUTS, [1000, 1500, 2000, 3000]);
  assert.deepEqual(measure.CLAIMS_CUTS, [5, 25, 100, 500]);
  assert.equal(measure.TOO_FEW, 50);
  assert.equal(measure.FEW_LABEL, "Too few to call");
  assert.equal(measure.NONE_LABEL, "No claims paid");
  assert.equal(measure.NA_LABEL, "Not available");
});

test("decilePhrase bounds", () => {
  assert.equal(measure.decilePhrase(9), "among the highest tenth of counties");
  assert.equal(measure.decilePhrase(0), "among the lowest tenth of counties");
  assert.equal(measure.decilePhrase(7), "higher than about 70% of counties");
  assert.equal(measure.decilePhrase(1), "higher than about 10% of counties");
  for (let d = 0; d <= 9; d += 1) assert.doesNotMatch(measure.decilePhrase(d), /100%|about 0%/);
});

test("deciles over 3,144 counties cover 0 to 9", () => {
  const rates = Array.from({ length: 3144 }, (_, i) => i * 1.5);
  const d = measure.deciles(rates);
  assert.equal(d[3143], 9);
  assert.equal(d[0], 0);
  assert.equal(new Set(d).size, 10);
});
