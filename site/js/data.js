// Loads the site's data files from data/ with relative paths.
// meta, national, counties and aliases load together at start. The map shapes
// load with the map.
//
// Contracts (docs/specs and the plan):
//   meta.json      generated, window, dollar_year, classes, too_few, hazards,
//                  names, not_available, notes, sources
//   national.json  {modeled, claims, prices}
//   counties.json  {"<fips>": {m: {...}, c: {...} | {na}}}

const BASE = "data/";

async function getJson(name) {
  const res = await fetch(`${BASE}${name}`);
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
  return res.json();
}

// A promise cached under a key; a failed fetch is not cached.
function cached(store, key, make) {
  if (!store.has(key)) {
    store.set(
      key,
      make().catch((err) => {
        store.delete(key);
        throw err;
      }),
    );
  }
  return store.get(key);
}

const cache = new Map();

// {meta, national, counties, aliases}, fetched together. Later calls share the
// first result.
export function loadAll() {
  return cached(cache, "all", async () => {
    const [meta, national, counties, aliases] = await Promise.all([
      getJson("meta.json"),
      getJson("national.json"),
      getJson("counties.json"),
      getJson("aliases.json"),
    ]);
    return { meta, national, counties, aliases };
  });
}

// County shapes as TopoJSON (objects counties and states, lon/lat).
export function shapes() {
  return cached(cache, "shapes", () => getJson("counties.topo.json"));
}

// Test hook: forget everything cached.
export function reset() {
  cache.clear();
}
