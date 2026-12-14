import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildIndex, find, normalize, labelFor, createCombobox } from "../js/search.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const META = read("./fixtures/meta.json");
const ALIASES = read("../data/aliases.json");

const FAKE = {
  "36061": ["New York County", "NY"],
  "36047": ["Kings County", "NY"],
  "11001": ["District of Columbia", "DC"],
  "01129": ["Washington County", "AL"],
  "41067": ["Washington County", "OR"],
  "35013": ["Doña Ana County", "NM"],
  "99001": ["East Washington County", "ZZ"],
};
const FAKE_ALIASES = { manhattan: "36061", brooklyn: "36047", dc: "11001", "washington dc": "11001" };

test("normalize drops case, accents and punctuation", () => {
  assert.equal(normalize("Doña Ana County, NM"), "dona ana county nm");
  assert.equal(normalize("D.C."), "d c");
});

test("labelFor writes the county with its state", () => {
  assert.equal(labelFor({ name: "New York County", state: "NY" }), "New York County, NY");
  assert.equal(labelFor(null), "");
});

test("prefix beats inside, then label A to Z", () => {
  const index = buildIndex(FAKE, FAKE_ALIASES);
  assert.deepEqual(find(index, "washington").map((r) => r.fips), ["11001", "01129", "41067", "99001"]);
});

test("a county is listed once; accents and empty queries", () => {
  const index = buildIndex(FAKE, FAKE_ALIASES);
  const got = find(index, "d");
  assert.equal(new Set(got.map((r) => r.fips)).size, got.length);
  assert.deepEqual(find(index, "DOÑA").map((r) => r.fips), ["35013"]);
  assert.deepEqual(find(index, ""), []);
});

test("search over the fixture names finds names and the real aliases file", () => {
  const index = buildIndex(META.names, ALIASES);
  assert.equal(find(index, "chester county, pa")[0].fips, "42029");
  assert.equal(find(index, "miami")[0].fips, "12086");
  const big = buildIndex({ ...META.names, "36061": ["New York County", "NY"], "11001": ["District of Columbia", "DC"] }, ALIASES);
  assert.equal(find(big, "manhattan")[0].fips, "36061");
  assert.equal(find(big, "dc")[0].fips, "11001");
});

// ---------- keyboard ----------

function box(opts = {}) {
  const picked = [];
  const seen = [];
  const combo = createCombobox({
    index: buildIndex(FAKE, FAKE_ALIASES),
    onSelect: (fips) => picked.push(fips),
    onChange: (s) => seen.push({ ...s }),
    ...opts,
  });
  return { combo, picked, seen, s: combo.state };
}

test("typing opens the list; nothing is active until an arrow key", () => {
  const { combo, s } = box();
  combo.setQuery("washington");
  assert.equal(s.open, true);
  assert.equal(s.active, -1);
  assert.deepEqual(s.results.map((r) => r.fips), ["11001", "01129", "41067", "99001"]);
  assert.match(s.announce, /^4 matches\./);
});

test("ArrowDown and ArrowUp move through the list and wrap", () => {
  const { combo, s } = box();
  combo.setQuery("washington");
  assert.equal(combo.key("ArrowDown"), true);
  assert.equal(s.active, 0);
  combo.key("ArrowDown");
  combo.key("ArrowDown");
  combo.key("ArrowDown");
  assert.equal(s.active, 3);
  combo.key("ArrowDown");
  assert.equal(s.active, 0);
  combo.key("ArrowUp");
  assert.equal(s.active, 3);
  combo.key("ArrowUp");
  assert.equal(s.active, 2);
});

test("ArrowUp from no selection goes to the last result", () => {
  const { combo, s } = box();
  combo.setQuery("washington");
  combo.key("ArrowUp");
  assert.equal(s.active, 3);
});

test("Home and End jump only once an option is active", () => {
  const { combo, s } = box();
  combo.setQuery("washington");
  assert.equal(combo.key("End"), false);
  combo.key("ArrowDown");
  assert.equal(combo.key("End"), true);
  assert.equal(s.active, 3);
  combo.key("Home");
  assert.equal(s.active, 0);
});

test("Enter picks the active county and calls onSelect with its FIPS", () => {
  const { combo, picked, s } = box();
  combo.setQuery("washington");
  combo.key("ArrowDown");
  combo.key("ArrowDown");
  assert.equal(combo.key("Enter"), true);
  assert.deepEqual(picked, ["01129"]);
  assert.equal(s.open, false);
  assert.equal(s.query, "Washington County, AL");
  assert.match(s.announce, /Washington County, AL selected\./);
});

test("Enter with no active option picks the first result", () => {
  const { combo, picked } = box();
  combo.setQuery("manhattan");
  combo.key("Enter");
  assert.deepEqual(picked, ["36061"]);
});

test("Enter does nothing with the list closed or empty, so a form can submit", () => {
  const { combo, picked } = box();
  assert.equal(combo.key("Enter"), false);
  combo.setQuery("zzzz");
  assert.equal(combo.state.open, true);
  assert.equal(combo.state.message, "No county matches.");
  assert.equal(combo.key("Enter"), false);
  assert.deepEqual(picked, []);
});

test("Escape closes the list and keeps the text; a second Escape clears it", () => {
  const { combo, s } = box();
  combo.setQuery("wash");
  combo.key("ArrowDown");
  assert.equal(combo.key("Escape"), true);
  assert.equal(s.open, false);
  assert.equal(s.active, -1);
  assert.equal(s.query, "wash");
  combo.key("Escape");
  assert.equal(s.query, "");
});

test("ArrowDown reopens a closed list for the text in the box", () => {
  const { combo, s } = box();
  combo.setQuery("kings");
  combo.key("Escape");
  assert.equal(s.open, false);
  combo.key("ArrowDown");
  assert.equal(s.open, true);
  assert.equal(s.active, 0);
});

test("a click picks by index; blur closes; focus reopens a non-empty box", () => {
  const { combo, picked, s } = box();
  combo.setQuery("wash");
  combo.pick(2);
  assert.deepEqual(picked, ["41067"]);
  combo.setQuery("kings");
  combo.blur();
  assert.equal(s.open, false);
  combo.focus();
  assert.equal(s.open, true);
});

test("setText sets the box without opening it or selecting", () => {
  const { combo, picked, s } = box();
  combo.setText("Kings County, NY");
  assert.equal(s.query, "Kings County, NY");
  assert.equal(s.open, false);
  assert.deepEqual(picked, []);
});

test("the list stops at the limit and says so", () => {
  const names = {};
  for (let i = 0; i < 60; i += 1) names[String(10000 + i)] = [`Test ${i} County`, "TX"];
  const { combo, s } = box({ index: buildIndex(names, {}) });
  combo.setQuery("test");
  assert.equal(s.results.length, 40);
  assert.equal(s.more, true);
  assert.match(s.message, /first 40/);
});

test("mountSearch wires the combobox pattern", () => {
  const src = readFileSync(new URL("../js/search.js", import.meta.url), "utf8");
  for (const needle of ['"role", "combobox"', "aria-activedescendant", "aria-expanded", "aria-controls", 'role: "listbox"', 'role: "option"', 'role: "status"', "event.key"]) {
    assert.ok(src.includes(needle), `missing ${needle}`);
  }
});
