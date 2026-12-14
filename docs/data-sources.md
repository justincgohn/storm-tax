# Data sources

| Data | Publisher | Address | Cached as |
|---|---|---|---|
| NRI 1.20 county table and hazard table | FEMA | https://hazards.fema.gov/nri/data-resources (county table: `NRI_Table_Counties.zip`) | `~/Library/Caches/storm-tax/nri/NRI_Table_Counties.csv`, `NRI_HazardInfo.csv` |
| NFIP Redacted Claims v3 | FEMA, OpenFEMA | https://www.fema.gov/about/reports-and-data/openfema/v3/NfipClaimsV3.parquet (about 103 MB) | `~/Library/Caches/storm-tax/NfipClaimsV3.parquet` |
| OpenFEMA field dictionary (occupancy codes) | FEMA | https://www.fema.gov/api/open/v1/OpenFemaDataSetFields | not cached; the codes are in decision 0002 |
| Producer and consumer price series | U.S. Bureau of Labor Statistics | https://api.bls.gov/publicAPI/v1/timeseries/data/ (public API v1, no key) | `~/Library/Caches/storm-tax/bls-<series>-<years>.json` |
| County shapes, names and aliases | U.S. Census Bureau cartographic boundary file, with Connecticut planning regions | copied into `site/data/` | committed |

BLS did not collect October 2025 CPI because of the federal shutdown, and the API returns "-" for that month. The build leaves that month out of the price series and averages the 11 published months for 2025, as BLS did.

Scripts send the User-Agent `CRE-data-research-script`. Raw files are never committed. If fema.gov refuses the script, save the FEMA files by hand (see the README).

Notice: This product uses the Federal Emergency Management Agency's OpenFEMA API, but is not endorsed by FEMA.
