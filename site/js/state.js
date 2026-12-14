// URL state. The address names the county and the map view:
// ?county=<5-digit FIPS>&view=modeled|claims. A part at its default is left
// out: no county, the modeled view. This module is the one owner of the query
// string. Pure functions.

export const VIEWS = ["modeled", "claims"];
export const DEFAULT_VIEW = "modeled";

// parse(search, meta) -> {county, view}. Unknown values fall back.
export function parse(search, meta) {
  const q = new URLSearchParams(search || "");
  const asked = q.get("county");
  const county = asked && Object.hasOwn(meta.names, asked) ? asked : null;
  const view = VIEWS.includes(q.get("view")) ? q.get("view") : DEFAULT_VIEW;
  return { county, view };
}

// toSearch({county, view}) -> "?county=...&view=claims" or "".
export function toSearch({ county, view }) {
  const p = [];
  if (county) p.push(`county=${county}`);
  if (view && view !== DEFAULT_VIEW) p.push(`view=${view}`);
  return p.length ? `?${p.join("&")}` : "";
}

// The path plus a query.
export function urlFor(location, query) {
  return `${location.pathname}${query}`;
}
