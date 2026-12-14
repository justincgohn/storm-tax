# Changelog

Dated entries for each release and each data refresh.

## 2026-12-13: Rebuild

A new build of the tool, on branch `redesign`. The live site stays the old build until this branch is merged.

- Scaffold for the Python pipeline `stormtax`, the cached fetch helper and the five decision records.
- Modeled building loss from the FEMA National Risk Index 1.20, paid flood claims from OpenFEMA NFIP Redacted Claims v3 (loss years 1996 to 2025, in 2025 dollars) and national insurance prices from BLS. The three measures are shown apart and never added or compared.
- New site in the house style: county map with a modeled and a claims view, county detail, U.S. charts, search, address that reproduces a view, and "Cite this view". No request goes to another host.
- Methodology page with the measures, classes, limits, county code handling, sentence rules, sources and the OpenFEMA notice.
- The old page's single headline number (modeled loss plus valued deaths plus flood payouts) is gone. Connecticut's flood claims are Not available by county because FEMA files them under the old counties.
- Data refresh: not yet run. The first build writes `site/data/` once the BLS daily limit allows.
