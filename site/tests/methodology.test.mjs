// The methodology page states figures that come from the data and the pipeline.
// This test reads them from the shared modules, the config and the meta file,
// and fails until the page agrees. It also checks the fixed wording. The real
// meta.json is used when it has been built; until then the fixture stands in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MODELED_LABELS, CLAIMS_LABELS, FEW_LABEL, NONE_LABEL, NA_LABEL } from "../js/measure.js";
import { SOURCES } from "../js/cite.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const html = read("../methodology.html");
const realMeta = new URL("../data/meta.json", import.meta.url);
const meta = JSON.parse(existsSync(realMeta) ? readFileSync(realMeta, "utf8") : read("./fixtures/meta.json"));
const config = read("../../pipeline/stormtax/config.py");
const text = html
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&rsquo;/g, "'")
  .replace(/\s+/g, " ");

// The 18 NRI hazard labels, from NRI_HazardInfo.csv, in the file's order.
const HAZARDS = [
  "Avalanche", "Coastal Flooding", "Cold Wave", "Drought", "Earthquake", "Hail", "Heat Wave", "Hurricane", "Ice Storm",
  "Inland Flooding", "Landslide", "Lightning", "Strong Wind", "Tornado", "Tsunami", "Volcanic Activity", "Wildfire", "Winter Weather",
];

test("all 18 hazard labels appear, and every label in meta does too", () => {
  assert.equal(HAZARDS.length, 18);
  for (const l of HAZARDS) assert.ok(text.includes(l), `missing hazard ${l}`);
  for (const { label } of meta.hazards) assert.ok(text.includes(label), `missing meta hazard ${label}`);
});

test("hazard prefixes in the config are the 18 the page covers", () => {
  const block = config.match(/HAZARDS = \(([\s\S]*?)\)/)[1];
  assert.equal([...block.matchAll(/"([A-Z]{4})"/g)].length, 18);
});

test("both class label sets and the three other fills appear", () => {
  for (const l of [...MODELED_LABELS, ...CLAIMS_LABELS, FEW_LABEL, NONE_LABEL, NA_LABEL]) assert.ok(text.includes(l), `missing: ${l}`);
});

test("the cuts and the too-few threshold match the data", () => {
  for (const c of [...meta.classes.modeled, ...meta.classes.claims]) assert.ok(text.includes(c.toLocaleString("en-US")), `missing cut ${c}`);
  assert.ok(text.includes(`fewer than ${meta.too_few} paid claims`));
});

test("the window, the dollar year and the fixed wording", () => {
  for (const s of ["1996 to 2025", "2025 dollars", "June 1998", "half up", "BLS public API v1", "3,144 counties"]) assert.ok(text.includes(s), `missing: ${s}`);
});

test("the OpenFEMA notice is verbatim", () => {
  assert.ok(text.includes("This product uses the Federal Emergency Management Agency's OpenFEMA API, but is not endorsed by FEMA."));
});

test("the claims rules are written: paid, negative rows, occupancy codes", () => {
  for (const s of ["Paid is more than 0", "negative", "4, 6, 17, 18 and 19", "Code 15", "residential condo association"]) assert.ok(text.includes(s), `missing: ${s}`);
  const nonres = config.match(/NONRES = frozenset\(\{([^}]*)\}\)/)[1].split(",").map((s) => s.trim());
  assert.deepEqual(nonres, ["4", "6", "17", "18", "19"]);
});

test("the drought note is plain", () => {
  assert.ok(text.includes("agriculture only"));
  assert.ok(text.includes("no building loss"));
  assert.ok(text.includes("18 hazards"));
});

test("Connecticut is explained, and its total is filled from the data", () => {
  assert.ok(text.includes("Connecticut"));
  assert.ok(text.includes("planning regions"));
  assert.ok(text.includes("old counties"));
  assert.match(html, /<span id="ct-paid">/);
  assert.ok(existsSync(new URL("../js/methodology.js", import.meta.url)));
  assert.match(read("../js/methodology.js"), /notes\.connecticut_paid/);
});

test("every recode, legacy code and territory rule is listed", () => {
  for (const s of ["02270", "02158", "02261", "02063", "02066", "02280", "02195", "02275", "46113", "46102", "51515", "51019", "12025", "12086", "60, 66, 69, 72 and 78", "Wade Hampton", "Dade"])
    assert.ok(text.includes(s), s);
  const recodes = [...config.match(/RECODES = \{([^}]*)\}/)[1].matchAll(/"(\d{5})": "(\d{5})"/g)];
  assert.equal(recodes.length, 4);
  for (const [, from, to] of recodes) assert.match(html, new RegExp(`<th scope="row">${from}[^<]*</th><td>[^<]*${to}`), `row for ${from}`);
});

test("the limits from the spec are all stated", () => {
  for (const s of [
    "County averages",
    "Modeled is not observed",
    "NRI 1.20 flood model",
    "Building value is replacement value",
    "One storm can be most of 30 years",
    "Claims without a county",
    "County code is the primary county",
    "Prices are national producer prices",
    "never a sum of counties",
  ])
    assert.ok(text.includes(s), `missing: ${s}`);
});

test("the three sources are linked, and the three source lines are quoted", () => {
  const urls = ["NRI_URL", "CLAIMS_URL", "BLS_URL"].map((k) => config.match(new RegExp(`${k} = "([^"]+)"`))[1]);
  assert.equal(urls.length, 3);
  for (const u of [...urls, "https://www.bls.gov/"]) assert.ok(html.includes(u), `missing link ${u}`);
  for (const id of ["PCU9241269241265", "PCU9241269241262", "CUUR0000SA0"]) assert.ok(text.includes(id), id);
  assert.ok(text.includes(meta.sources.nri.date) && text.includes(meta.sources.claims.as_of));
  for (const l of Object.values(SOURCES)) assert.ok(text.includes(l), `missing source line text ${l}`);
});

test("the sentence rules and the citation are covered", () => {
  for (const s of ["two significant figures", "under 1%", "among the highest tenth of counties", "among the lowest tenth of counties", "Cite this view", "?county=42029&view=claims"]) assert.ok(text.includes(s), `missing: ${s}`);
});

test("the byline is exact", () => {
  assert.ok(html.includes('<p class="byline">By <a href="https://justingohn.com">Justin C Gohn CRE MAI</a></p>'));
});

test("no em dash and no firm name", () => {
  assert.ok(!html.includes("\u2014"));
  assert.ok(!new RegExp(["gohn" + "wood", "gohn and" + " company"].join("|"), "i").test(html));
});
