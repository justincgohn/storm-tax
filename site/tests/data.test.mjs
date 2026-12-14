import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as data from "../js/data.js";
import { classOf, claimsClass, deciles, MODELED_CUTS } from "../js/measure.js";

const site = new URL("../", import.meta.url);
const fixtures = new URL("./fixtures/", import.meta.url);

// The real meta, national and counties files are not built yet, so the loader
// is tested against small fixtures. Shapes and aliases are the real files.
function fileFor(url) {
  const name = String(url).replace(/^data\//, "");
  if (["meta.json", "national.json", "counties.json"].includes(name)) return new URL(name, fixtures);
  return new URL(`data/${name}`, site);
}

function stubFetch() {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    try {
      const body = readFileSync(fileFor(url), "utf8");
      return { ok: true, status: 200, json: async () => JSON.parse(body) };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  };
  return calls;
}

beforeEach(() => data.reset());

test("loadAll returns meta, national, counties and aliases, once", async () => {
  const calls = stubFetch();
  const all = await data.loadAll();
  assert.deepEqual(Object.keys(all).sort(), ["aliases", "counties", "meta", "national"]);
  assert.deepEqual(all.meta.window, [1996, 2025]);
  assert.equal(all.counties["42029"].m.rate, 760.7);
  assert.ok(all.aliases && typeof all.aliases === "object");
  assert.equal(await data.loadAll(), all);
  assert.equal(calls.length, 4);
});

test("a failed load is not cached", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  await assert.rejects(() => data.loadAll(), /Could not load/);
  const calls = stubFetch();
  await data.loadAll();
  assert.equal(calls.length, 4);
});

test("shapes load once", async () => {
  const calls = stubFetch();
  const topo = await data.shapes();
  assert.equal(topo.type, "Topology");
  await data.shapes();
  assert.equal(calls.filter((c) => c.includes("counties.topo.json")).length, 1);
});

// Stored classes and deciles must agree with the measure. Runs on the fixture
// always and on the real file once the build has written it.
function checkStored(counties, label) {
  const fips = Object.keys(counties);
  const ds = deciles(fips.map((f) => counties[f].m.rate));
  fips.forEach((f, i) => {
    const { m, c } = counties[f];
    assert.equal(m.k, classOf(m.rate, MODELED_CUTS), `${label} ${f} modeled k`);
    if (c && c.k !== undefined) assert.equal(c.k, claimsClass(c.n, c.rate), `${label} ${f} claims k`);
    if (fips.length === 3144) assert.equal(m.d, ds[i], `${label} ${f} decile`);
  });
  return fips.length;
}

test("stored k match the measure in the fixture", () => {
  const counties = JSON.parse(readFileSync(new URL("counties.json", fixtures), "utf8"));
  assert.equal(checkStored(counties, "fixture"), 4);
});

test("stored k and d match the measure in the real counties.json", (t) => {
  const path = new URL("data/counties.json", site);
  if (!existsSync(path)) return t.skip("site/data/counties.json is not built yet");
  const counties = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(checkStored(counties, "real"), 3144);
});
