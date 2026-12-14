// The source-line rule: every exhibit has a source line beneath it, and the
// line is one of the three the brief gives. The static pages, the exhibit
// builders (detail.js, landing.js, map.js) and the shared lines in cite.js are
// checked here. The rendered check is done in a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as cite from "../js/cite.js";

const SITE = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, SITE), "utf8");

const LINES = [
  "Source: FEMA National Risk Index 1.20 (December 2025).",
  "Source: FEMA, OpenFEMA NFIP Redacted Claims v3, loss years 1996 to 2025, in 2025 dollars.",
  "Source: U.S. Bureau of Labor Statistics, Producer Price Index and Consumer Price Index.",
];

// Exhibits filled by scripts: map.js builds #map, detail.js builds #detail,
// landing.js builds #exhibits. The cite box holds no data.
const SCRIPTED = ["detail"];
const NO_DATA = ["cite-box"];

function exhibits(html) {
  const found = [];
  for (const [, attrs, body] of html.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)) {
    const cls = (attrs.match(/class="([^"]*)"/) || [, ""])[1].split(/\s+/);
    if (!cls.includes("exhibit") && !cls.includes("detail-exhibit")) continue;
    const id = (attrs.match(/\bid="([^"]*)"/) || [, ""])[1];
    const label = (attrs.match(/aria-labelledby="([^"]*)"/) || [, id])[1];
    const sources = [...body.matchAll(/<p class="source-line"/g)].length;
    found.push({ id, label, cls, body, sources });
  }
  return found;
}

test("the three source lines read exactly as the brief gives them", () => {
  assert.equal(cite.line("modeled"), LINES[0]);
  assert.equal(cite.line("claims"), LINES[1]);
  assert.equal(cite.line("prices"), LINES[2]);
  assert.deepEqual(Object.values(cite.SOURCES), LINES);
});

test("index.html: the map exhibit is filled by map.js, which writes a source line", () => {
  const html = read("index.html");
  assert.match(html, /<div id="map"><\/div>/);
  const js = read("js/map.js");
  assert.match(js, /h\("p", \{ class: "source-line" \}\)/);
  assert.match(js, /sourceLine\.textContent = line\(view\)/);
  assert.match(js, /el\.replaceChildren\([^)]*sourceLine/);
});

test("index.html: every other static exhibit is scripted or holds no data", () => {
  const list = exhibits(read("index.html"));
  assert.ok(list.length >= 3, `found only ${list.length} exhibits`);
  for (const ex of list) {
    if (ex.label === "map-title") continue;
    const ok = SCRIPTED.includes(ex.id) || NO_DATA.some((c) => ex.cls.includes(c));
    assert.ok(ok, `exhibit ${ex.label} is static: give it a source line or add it here`);
  }
  assert.match(read("index.html"), /<div id="exhibits"><\/div>/);
});

test("index.html: the cite box holds no chart, table or figure", () => {
  for (const ex of exhibits(read("index.html"))) {
    if (!NO_DATA.some((c) => ex.cls.includes(c))) continue;
    assert.doesNotMatch(ex.body, /chart-box|<table|<dl|<svg/);
  }
});

test("detail.js: every detail exhibit is given a source line", () => {
  const js = read("js/detail.js");
  assert.match(js, /function exhibit\([\s\S]*?class: "source-line"/);
  assert.doesNotMatch(js, /h\("p", \{ class: "source-line", text: line\("modeled"\) \}\)/, "one source line per exhibit");
  const calls = [...js.matchAll(/= exhibit\(([\s\S]*?)\n\s*\);/g)].map((m) => m[1]);
  assert.ok(calls.length >= 2, `found ${calls.length} detail exhibits`);
  for (const c of calls) assert.match(c.trim(), /line\("(modeled|claims)"\),?$/, `exhibit call without a source line: ${c.slice(-60)}`);
});

test("landing.js: all three U.S. exhibits are given a source line", () => {
  const js = read("js/landing.js");
  assert.match(js, /function exhibit\([\s\S]*?class: "source-line"/);
  const calls = [...js.matchAll(/= exhibit\(([\s\S]*?)\n\s*\);/g)].map((m) => m[1]);
  assert.equal(calls.length, 3);
  const used = calls.map((c) => c.match(/line\("(\w+)"\),?$/)?.[1]);
  assert.deepEqual(used, ["modeled", "claims", "prices"]);
});

test("methodology.html: no exhibit blocks, and every source line is one of the three", () => {
  const html = read("methodology.html");
  assert.equal(exhibits(html).length, 0, "methodology.html gained an exhibit: check its source line");
  const found = [...html.matchAll(/<p class="source-line">([^<]*)<\/p>/g)].map((m) => m[1]);
  assert.ok(found.length >= 2);
  for (const l of found) assert.ok(LINES.includes(l), `unknown source line: ${l}`);
  const tables = [...html.matchAll(/<table class="data-table">[\s\S]*?<\/table>\s*<\/div>\s*(<p class="source-line">[^<]*<\/p>)?/g)];
  const classTables = tables.filter((m) => /<caption>(Modeled|Claims) map classes/.test(m[0]));
  assert.equal(classTables.length, 2, "the two class tables");
  for (const m of classTables) assert.ok(m[1], "a class table has no source line under it");
});
