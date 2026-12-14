# Changelog

Dated entries for each release and each data refresh.

## 2026-12-13: Rebuild

A new build of the tool, live on 2026-12-14. Pages now publishes `site/` through GitHub Actions; the old page in `docs/` is removed.

- Scaffold for the Python pipeline `stormtax`, the cached fetch helper and the five decision records.
- Modeled building loss from the FEMA National Risk Index 1.20, paid flood claims from OpenFEMA NFIP Redacted Claims v3 (loss years 1996 to 2025, in 2025 dollars) and national insurance prices from BLS. The three measures are shown apart and never added or compared.
- New site in the house style: county map with a modeled and a claims view, county detail, U.S. charts, search, address that reproduces a view, and "Cite this view". No request goes to another host.
- Methodology page with the measures, classes, limits, county code handling, sentence rules, sources and the OpenFEMA notice.
- The old page's single headline number (modeled loss plus valued deaths plus flood payouts) is gone. Connecticut's flood claims are Not available by county because FEMA files them under the old counties.
- First data build: NRI 1.20, NFIP claims 1996 to 2025 (file of 2026-11-15), BLS prices through the latest shared month. October 2025 CPI was not collected, so the 2025 average uses 11 months.
