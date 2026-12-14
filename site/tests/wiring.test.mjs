// How main.js, state.js, cite.js and the page fit together. main.js needs a
// DOM, so these checks read the source. The live behavior is checked in a
// browser (Task 10 report).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const main = read("js/main.js");
const html = read("index.html");

const between = (a, b) => main.slice(main.indexOf(a), main.indexOf(b));

test("main reads and writes the address only through state.js", () => {
  assert.match(main, /urlState\.parse\(location\.search, meta\)/);
  assert.match(main, /urlState\.toSearch\(state\)/);
  assert.doesNotMatch(main, /URLSearchParams/);
});

test("user actions push history and the first load replaces it", () => {
  assert.match(main, /history\.pushState\(null, "", urlState\.urlFor\(location, query\(\)\)\)/);
  assert.match(main, /history\.replaceState\(null, "", urlState\.urlFor\(location, query\(\)\)\)/);
  for (const fn of ["onCounty", "closeCounty", "onView"]) {
    const start = main.indexOf(`function ${fn}(`);
    assert.ok(start > 0, fn);
    assert.match(main.slice(start, start + 400), /pushUrl\(\)/, fn);
  }
});

test("Back and Forward read the address and write nothing", () => {
  assert.match(main, /addEventListener\("popstate", applyAddress\)/);
  const body = between("function applyAddress", 'addEventListener("popstate"');
  assert.ok(body.length > 20);
  assert.doesNotMatch(body, /pushUrl|replaceUrl|history\./);
  assert.match(body, /showView\(next\.view\)/);
  assert.match(body, /showCounty\(next\.county/);
});

test("the map view switch, map select and search select are wired", () => {
  assert.match(main, /map\.create\(/);
  assert.match(main, /onSelect: \(fips\) => onCounty\(fips, \{ zoom: false \}\)/);
  assert.match(main, /onView/);
  assert.match(main, /onSelect: \(fips\) => onCounty\(fips\)/);
});

test("search is mounted once, through arrive, and shows a map pick", () => {
  assert.doesNotMatch(main, /mountSearch/);
  assert.equal([...main.matchAll(/arrive\(/g)].length, 1);
  assert.match(main, /search\.input\.value !== label\) search\.setValue\(label\)/);
});

test("the citation is refreshed on every change and mounted once", () => {
  assert.match(main, /cite\.citation\(/);
  assert.equal([...main.matchAll(/cite\.mount\(/g)].length, 1);
  assert.ok([...main.matchAll(/updateCite\(\)/g)].length >= 4);
});

test("Close sends focus to the search box", () => {
  assert.match(between("function closeCounty", "// ---------- View"), /search\.input\.focus\(\)/);
});

test("popstate is registered before the first draw", () => {
  assert.ok(main.indexOf('addEventListener("popstate"') < main.indexOf("mapView.render(counties, state.view)"));
});

test("load failures are announced as alerts", () => {
  assert.ok([...main.matchAll(/role: "alert"|setAttribute\("role", "alert"\)/g)].length >= 2);
});

test("the page has the search input, map, detail and exhibit mounts, and loads main.js", () => {
  for (const id of ["search-input", "map", "detail", "exhibits", "lede", "load-status", "cite-text", "cite-copy", "print", "cite-status"]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /class="search"/);
  assert.match(html, /<script type="module" src="js\/main\.js"><\/script>/);
  assert.doesNotMatch(html, /Task \d/);
});
