import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as map from "../js/map.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const meta = fixture("meta.json");
const counties = fixture("counties.json");

const chester = counties["42029"];
const none = counties["48301"];
const ct = { m: { rate: 900, k: 0 }, c: { na: "connecticut" } };
const few = { m: { rate: 900, k: 0 }, c: { n: 12, rate: null, k: "few" } };

test("fillClass: modeled view reads m.k", () => {
  assert.equal(map.fillClass(chester, "modeled"), "k0");
  assert.equal(map.fillClass(counties["12086"], "modeled"), "k2");
  assert.equal(map.fillClass(ct, "modeled"), "k0");
});

test("fillClass: claims view reads c.k", () => {
  assert.equal(map.fillClass(chester, "claims"), "k2");
  assert.equal(map.fillClass(counties["12086"], "claims"), "k4");
  assert.equal(map.fillClass(none, "claims"), "none");
  assert.equal(map.fillClass(few, "claims"), "few");
  assert.equal(map.fillClass({ c: { n: 34, k: 2, rate: 4.4 } }, "claims"), "few");
  assert.equal(map.fillClass({ c: { n: 80 } }, "claims"), "na");
});

test("fillClass: not available", () => {
  assert.equal(map.fillClass(ct, "claims"), "na");
  assert.equal(map.fillClass(undefined, "claims"), "na");
  assert.equal(map.fillClass(null, "modeled"), "na");
});

test("cssClass", () => {
  assert.equal(map.cssClass("k3"), "cls-k3");
  assert.equal(map.cssClass("few"), "cls-few");
  assert.equal(map.cssClass("none"), "cls-none");
  assert.equal(map.cssClass("na"), "na");
});

test("hoverText: modeled", () => {
  assert.equal(map.hoverText("42029", chester, "modeled", meta), "Chester County, PA. $761 per $1 million of building value.");
  assert.equal(map.hoverText("12086", counties["12086"], "modeled", meta), "Miami-Dade County, FL. $1,700 per $1 million of building value.");
});

test("hoverText: claims", () => {
  assert.equal(map.hoverText("42029", chester, "claims", meta), "Chester County, PA. Flood claims: $71 per $1 million a year.");
  assert.equal(map.hoverText("48301", none, "claims", meta), "Loving County, TX. No flood claims paid.");
  assert.equal(map.hoverText("48301", few, "claims", meta), "Loving County, TX. Too few claims to call.");
});

test("hoverText: not available", () => {
  assert.equal(map.hoverText("09110", ct, "claims", meta), "Capitol Planning Region, CT. Not available.");
  assert.equal(map.hoverText("09110", ct, "modeled", meta), "Capitol Planning Region, CT. $900 per $1 million of building value.");
  assert.equal(map.hoverText("99999", undefined, "claims", meta), "Not available.");
});

test("scaleEntries: modeled has five classes only", () => {
  const e = map.scaleEntries("modeled");
  assert.deepEqual(e.map((x) => x.label), ["Under $1,000", "$1,000 to $1,500", "$1,500 to $2,000", "$2,000 to $3,000", "$3,000 and over"]);
  assert.deepEqual(e.map((x) => x.cls), ["k0", "k1", "k2", "k3", "k4"]);
});

test("scaleEntries: claims adds few, none and not available", () => {
  const e = map.scaleEntries("claims");
  assert.deepEqual(e.map((x) => x.label), ["Under $5", "$5 to $25", "$25 to $100", "$100 to $500", "$500 and over", "Too few to call", "No claims paid", "Not available"]);
  assert.deepEqual(e.slice(5).map((x) => x.cls), ["few", "none", "na"]);
});

test("scaleTitleFor and notes", () => {
  assert.match(map.scaleTitleFor("claims", meta), /1996 to 2025, in 2025 dollars/);
  assert.match(map.scaleTitleFor("modeled", meta), /per \$1 million of building value/);
  assert.equal(map.CLAIMS_NOTE, "Connecticut is not available for claims: its claims use the old counties.");
});

test("the map svg points to the search box as the keyboard route", () => {
  assert.match(map.SEARCH_HINT, /search box/);
  assert.match(map.SEARCH_HINT, /keyboard/);
  const src = readFileSync(new URL("../js/map.js", import.meta.url), "utf8");
  assert.match(src, /aria-describedby/);
});
