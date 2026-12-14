import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as cite from "../js/cite.js";

const META = JSON.parse(readFileSync(new URL("./fixtures/meta.json", import.meta.url), "utf8"));
const URL_BASE = "https://justincgohn.github.io/storm-tax/";
const BY = "By Justin C Gohn CRE MAI.";

test("the three source lines are exact", () => {
  assert.equal(cite.SOURCES.modeled, "Source: FEMA National Risk Index 1.20 (December 2025).");
  assert.equal(cite.SOURCES.claims, "Source: FEMA, OpenFEMA NFIP Redacted Claims v3, loss years 1996 to 2025, in 2025 dollars.");
  assert.equal(cite.SOURCES.prices, "Source: U.S. Bureau of Labor Statistics, Producer Price Index and Consumer Price Index.");
  assert.equal(cite.line("modeled"), cite.SOURCES.modeled);
  assert.equal(cite.line("claims"), cite.SOURCES.claims);
  assert.equal(cite.line("prices"), cite.SOURCES.prices);
  assert.throws(() => cite.line("nope"));
});

test("site constants and byline", () => {
  assert.equal(cite.SITE_TITLE, "Storm Tax");
  assert.equal(cite.SITE_URL, URL_BASE);
  assert.equal(cite.BYLINE, "Justin C Gohn CRE MAI");
  assert.equal(cite.BYLINE_URL, "https://justingohn.com");
});

test("citation leaves defaults out of the link", () => {
  assert.equal(
    cite.citation({ fips: "42029", name: "Chester County, PA", view: "modeled" }, META),
    `Storm Tax: Modeled building loss, Chester County, PA. NRI 1.20, December 2025. ${BY} ${URL_BASE}?county=42029`,
  );
  assert.equal(
    cite.citation({ fips: "42029", name: "Chester County, PA", view: "claims" }, META),
    `Storm Tax: Paid flood claims, Chester County, PA. NFIP claims as of 2026-11-15. ${BY} ${URL_BASE}?county=42029&view=claims`,
  );
  assert.equal(
    cite.citation({ fips: null, name: "United States", view: "modeled" }, META),
    `Storm Tax: Modeled building loss, United States. NRI 1.20, December 2025. ${BY} ${URL_BASE}`,
  );
});
