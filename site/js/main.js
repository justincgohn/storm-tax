// Page wiring: the arrival lede and U.S. exhibits, the map and its view
// switch, the county search, the county detail and the citation.
//
// The address (?county=...&view=...) is read and written only through
// state.js. A county picked in search or on the map, and a view switch, push a
// history entry. The first load replaces the entry. Back and Forward read the
// address and write nothing.

import { loadAll, shapes } from "./data.js";
import * as map from "./map.js";
import { arrive } from "./landing.js";
import * as detail from "./detail.js";
import * as cite from "./cite.js";
import * as urlState from "./state.js";
import { labelFor } from "./search.js";

const $ = (id) => document.getElementById(id);

async function start() {
  const status = $("load-status");
  try {
    const [{ meta, national, counties, aliases }, topo] = await Promise.all([loadAll(), shapes()]);
    const state = urlState.parse(location.search, meta);

    const placeOf = (fips) => labelFor({ name: meta.names[fips][0], state: meta.names[fips][1] });

    // ---------- Address ----------
    const query = () => urlState.toSearch(state);
    function pushUrl() {
      if (query() !== location.search) history.pushState(null, "", urlState.urlFor(location, query()));
    }
    function replaceUrl() {
      if (query() !== location.search) history.replaceState(null, "", urlState.urlFor(location, query()));
    }

    function updateCite() {
      const fips = state.county;
      const name = fips ? placeOf(fips) : "United States";
      $("cite-text").textContent = cite.citation({ fips, name, view: state.view }, meta);
    }

    // ---------- Detail ----------
    function showDetail({ focus }) {
      const box = $("detail");
      try {
        const heading = detail.render(box, { fips: state.county, meta, national, counties, onClose: () => closeCounty() });
        if (focus && heading) {
          heading.focus({ preventScroll: true });
          const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
          box.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
        }
      } catch (err) {
        box.hidden = false;
        box.replaceChildren(Object.assign(document.createElement("p"), { className: "state-note", role: "alert", textContent: "The county detail did not load. Pick the county again, or reload the page." }));
        console.error(err);
      }
    }

    // ---------- Selection ----------
    // Show a county (or none) without touching the address.
    function showCounty(fips, { zoom, focus }) {
      state.county = fips;
      mapView.select(fips);
      if (fips) {
        if (zoom) mapView.zoomTo(fips);
        const label = placeOf(fips);
        if (search.input.value !== label) search.setValue(label);
        showDetail({ focus });
      } else {
        search.setValue("");
        detail.clear($("detail"));
      }
      updateCite();
    }

    // A county was picked in search or on the map: a user action.
    function onCounty(fips, { zoom = true } = {}) {
      if (!Object.hasOwn(meta.names, fips)) return;
      showCounty(fips, { zoom, focus: true });
      pushUrl();
    }

    function closeCounty() {
      showCounty(null, {});
      pushUrl();
      search.input.focus();
    }

    // ---------- View ----------
    function showView(view) {
      state.view = view;
      mapView.render(counties, view);
      updateCite();
    }

    function onView(view) {
      if (view === state.view) return;
      showView(view);
      pushUrl();
    }

    // ---------- Build ----------
    const mapView = map.create($("map"), topo, { meta, onSelect: (fips) => onCounty(fips, { zoom: false }), onView });
    // The arrival view mounts the county search. It is the only mount.
    const { search } = arrive(
      { lede: $("lede"), search: $("search-input"), exhibits: $("exhibits") },
      { meta, national, aliases, onSelect: (fips) => onCounty(fips) },
    );

    // Back and Forward: read the address, change what differs, write nothing.
    function applyAddress() {
      const next = urlState.parse(location.search, meta);
      if (next.view !== state.view) showView(next.view);
      if (next.county !== state.county) showCounty(next.county, { zoom: true, focus: false });
      else updateCite();
    }
    addEventListener("popstate", applyAddress);

    // First load: draw, open a county from the address, then tidy the address.
    mapView.render(counties, state.view);
    if (state.county) showCounty(state.county, { zoom: true, focus: false });
    replaceUrl();
    updateCite();
    cite.mount({ textEl: $("cite-text"), copyButton: $("cite-copy"), printButton: $("print"), statusEl: $("cite-status") });
    status.textContent = "";
  } catch (err) {
    status.setAttribute("role", "alert");
    status.textContent = "The data did not load. Reload the page to try again.";
    console.error(err);
  }
}

start();
