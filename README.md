# Storm Tax

How much damage do natural hazards do to buildings here each year, for their value, and what has flood insurance actually paid? Every U.S. county and the nation, from FEMA and the Bureau of Labor Statistics.

The site shows three separate measures and never compares one with another:

1. Modeled building loss, from the FEMA National Risk Index 1.20 (18 hazards, insured or not).
2. Paid flood claims, from the OpenFEMA NFIP Redacted Claims file, loss years 1996 to 2025, in 2025 dollars.
3. National insurance prices, from BLS producer and consumer price series. Not a cost for any county.

By Justin C Gohn CRE MAI, https://justingohn.com. The method is on the site's methodology page and in [docs/methodology.md](docs/methodology.md).

This is the rebuild on branch `redesign`. The live site stays the old build until the branch is merged.

## Layout

```
site/        the published site: HTML, CSS, ES modules, vendored D3, data/
  data/      meta.json, national.json, counties.json (built), counties.topo.json, aliases.json
  tests/     node tests for the site
pipeline/    the Python build (package stormtax) and its tests
shared/      measure-cases.json, run by both the Python and the JS tests
docs/        specs/, plans/, decisions/, methodology.md, data-sources.md, data-dictionary.md
```

There is no build step for the site. `site/` is published as it stands by `.github/workflows/pages.yml`, without `site/tests`. Nothing on the page loads from another host.

## Build the data

The build needs Python 3.12 and [uv](https://docs.astral.sh/uv/).

```
uv run python -m stormtax build
```

It reads the cached FEMA files and the BLS series, checks them, writes `site/data/meta.json`, `national.json` and `counties.json`, and prints a summary: national figures, counties in each class, claims with no county, recodes and territories. The build stops with a message naming the problem when a source is missing, a required field is gone, or a county code is unknown.

### The cache

Raw files are kept in `~/Library/Caches/storm-tax/` and are never committed:

| Path | What |
|---|---|
| `nri/NRI_Table_Counties.csv` | The county table, unzipped from `NRI_Table_Counties.zip`. |
| `nri/NRI_HazardInfo.csv` | The hazard labels, unzipped from the same `NRI_Table_Counties.zip`. |
| `NfipClaimsV3.parquet` | The OpenFEMA NFIP Redacted Claims file, version 3 (about 103 MB). |
| `bls-<series>-<years>.json` | BLS replies, one per series and span of at most 10 years. |

The build downloads any FEMA file that is missing from the cache, using the User-Agent `CRE-data-research-script`, and fills the BLS replies the same way. Files already in the cache are not downloaded again. If fema.gov refuses the script, save the files by hand:

1. In a browser, download the NRI county table zip from https://www.fema.gov/about/reports-and-data/openfema/nri/v120/NRI_Table_Counties.zip. The zip holds `NRI_Table_Counties.csv` and `NRI_HazardInfo.csv`, so there is no separate hazard download. Download `NfipClaimsV3.parquet` from https://www.fema.gov/about/reports-and-data/openfema/v3/NfipClaimsV3.parquet.
2. Make the folders: `mkdir -p ~/Library/Caches/storm-tax/nri`.
3. Unzip the county table zip into `~/Library/Caches/storm-tax/nri/`.
4. Move `NfipClaimsV3.parquet` into `~/Library/Caches/storm-tax/`.
5. Run the build again.

BLS allows a limited number of keyless requests a day. If the build stops on a BLS limit, run it again the next day. Replies already received are kept in the cache.

## Tests

```
node --test 'site/tests/*.test.mjs' && uv run pytest
```

Node 20 or later. The site tests use small fixtures in `site/tests/fixtures/`, so they pass before the real data is built. When `site/data/meta.json` exists, the methodology test reads it.

## Refresh each year

Once a year, by hand, with a CHANGELOG entry:

1. Save the new NRI version and the current claims file into the cache (see above). Delete the old files first so nothing stale is read.
2. Move the window forward one year: `WINDOW` and `DOLLAR_YEAR` in `pipeline/stormtax/config.py`, and `CLAIMS_AS_OF` in `pipeline/stormtax/build.py`.
3. Update the year and the NRI version in the three source lines in `site/js/cite.js`, and in the matching text in `site/methodology.html`. The tests name the old lines and fail until both agree.
4. Run `uv run python -m stormtax build`. Read the summary. Any new county code stops the build: add it to `docs/decisions/0003-county-codes.md` and `pipeline/stormtax/config.py`.
5. Check the class cuts still make sense (decision 0001) and the hand checks in `docs/data-dictionary.md`.
6. Run the tests, look at the site in a browser, then commit and push.

Decisions are in [docs/decisions/](docs/decisions/). The design is in [docs/specs/](docs/specs/).

## License

MIT. See [LICENSE](LICENSE). The data belongs to FEMA and the Bureau of Labor Statistics. This product uses the Federal Emergency Management Agency's OpenFEMA API, but is not endorsed by FEMA.
