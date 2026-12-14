import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as state from "../js/state.js";

const META = JSON.parse(readFileSync(new URL("./fixtures/meta.json", import.meta.url), "utf8"));

test("parse falls back to the defaults", () => {
  assert.deepEqual(state.parse("", META), { county: null, view: "modeled" });
  assert.deepEqual(state.parse("?county=99999&view=nope", META), { county: null, view: "modeled" });
});

test("parse keeps a known county, including one with no claims data", () => {
  assert.deepEqual(state.parse("?county=09110&view=claims", META), { county: "09110", view: "claims" });
});

test("toSearch leaves out defaults", () => {
  assert.equal(state.toSearch({ county: null, view: "modeled" }), "");
  assert.equal(state.toSearch({ county: "42029", view: "modeled" }), "?county=42029");
  assert.equal(state.toSearch({ county: "42029", view: "claims" }), "?county=42029&view=claims");
  assert.equal(state.toSearch({ county: null, view: "claims" }), "?view=claims");
});
