# Methodology

This is the method behind every figure on Storm Tax. The same text is on the site's methodology page (`site/methodology.html`), which is the version to cite. Decisions are in `docs/decisions/`, fields in `docs/data-dictionary.md`, source addresses in `docs/data-sources.md`.

The site shows three separate measures and never compares one with another.

## Modeled building loss

Source: FEMA National Risk Index (NRI) 1.20, December 2025, county table. For county C:

- Building loss: `EAL_VALB`, expected annual loss to buildings in dollars, all 18 hazards, insured or not.
- Building value: `BUILDVALUE`, FEMA's building replacement value.
- Rate: `EAL_VALB / BUILDVALUE x 1,000,000`, dollars a year per $1 million of building value.
- By hazard: `<HAZ>_EALB` for the 18 prefixes. A missing value is 0. A hazard with no loss is never shown. In a county, hazards under 1% of its building loss are one bar, "Other hazards".
- Tenth: rank counties by rate. `share = (counties with a smaller rate) / (3,144 - 1)`, `decile = floor(share x 10)`, kept from 0 to 9. The page says "higher than about N% of counties", "among the highest tenth of counties" (9) or "among the lowest tenth of counties" (0). Never an exact percentile.
- National: sum of `EAL_VALB` over sum of `BUILDVALUE` for the 3,144 counties, never an average of rates.

The 3,144 counties are the NRI `STCOFIPS` values with `STATEFIPS <= '56'`. They match the county shapes exactly.

NRI models drought for agriculture only, so drought has no building loss. "18 hazards" is NRI's own count.

## Paid flood claims

Source: OpenFEMA NFIP Redacted Claims v3 (`NfipClaimsV3.parquet`), as of 2026-11-15.

- Paid: `amountPaidOnBuildingClaim + amountPaidOnContentsClaim + amountPaidOnIncreasedCostOfComplianceClaim`, nulls as 0.
- A paid claim: Paid > 0. Rows with a negative Paid amount are left out. Rows with Paid of 0 are not paid claims.
- Window: `yearOfLoss` 1996 to 2025, 30 full years. 2026 is unfinished. Before 1996 there are 782,225 of the 2,731,064 rows in the file (29%), left out.
- 2025 dollars: Paid x (CPI-U 2025 annual average / CPI-U annual average of the loss year). CPI-U is BLS `CUUR0000SA0`. An annual average is the mean of 12 monthly values (`M01` to `M12`, never `M13`). A window year without 12 months fails the build. October 2025 CPI was not collected, because of the federal shutdown, and BLS has no value for it. The 2025 average uses the 11 published months, as BLS did.
- Yearly paid: 30 values per county in 2025 dollars, a year with no rows is 0. Average is the sum over 30. Rate is average over `BUILDVALUE` x 1,000,000.
- Largest year: the earliest year with the most Paid, and its share of the sum.
- Non-residential share: Paid on `occupancyType` codes 4, 6, 17, 18 and 19 over all Paid. The codes are from the official OpenFEMA dictionary (decision 0002). Code 15 is a residential condo association and counts as residential.
- Too few to call: fewer than 50 paid claims in the window. No rate class and no rank.
- No claims paid: no paid claim in the window.
- National: every row in the window, including rows with no county code (10,867 of 1,937,662) and territories. Never a sum of counties.

### County codes

| Code | Handling |
|---|---|
| No code | National figure only. |
| 09001 to 09015 (Connecticut old counties) | Connecticut planning regions show Not available for claims. The statewide old-county paid total is `meta.notes.connecticut_paid`, in 2025 dollars like every claims dollar, shown in the Connecticut detail sentence and on the methodology page. |
| 02270 | Recoded to 02158. |
| 02261 | Not allocable. 02063 and 02066 are Not available for claims. |
| 02280 | Not allocable. 02195 and 02275 are Not available for claims if a paid claim in the window carries the old code. |
| 46113 | Recoded to 46102. |
| 51515 | Recoded to 51019. |
| 12025 | Recoded to 12086. |
| State codes 60, 66, 69, 72, 78 | Territories: national figure only, counted in the build summary. |

Any other code outside the county set fails the build with `geography.UnknownCounty`.

## Insurance prices

BLS public API v1, no key. `PCU9241269241265` (commercial multiple peril premiums), `PCU9241269241262` (homeowners premiums) and `CUUR0000SA0` (CPI-U). The price series has no point for October 2025, because the CPI was not collected that month. Each series is indexed to its June 1998 value, set to 100, and runs to the latest month all three share. National producer prices, not a cost for any county.

## Classes

Dollars a year per $1 million of building value. A value equal to a cut goes to the higher class.

| View | Cuts | Classes |
|---|---|---|
| Modeled | 1,000, 1,500, 2,000, 3,000 | Under $1,000; $1,000 to $1,500; $1,500 to $2,000; $2,000 to $3,000; $3,000 and over |
| Claims | 5, 25, 100, 500 | Under $5; $5 to $25; $25 to $100; $100 to $500; $500 and over |

The claims view adds No claims paid, Too few to call and Not available.

## Rounding and sentences

Rounding is half up, `floor(x * 10^d + 0.5) / 10^d`, the same in Python (`measure.py`) and JavaScript (`measure.js`). Both pass `shared/measure-cases.json`.

- Dollars under $1,000 are exact. From $1,000, two significant figures with thousand, million or billion. "about" before a rounded total in a lede.
- Rates are whole dollars under $1,000 and two significant figures from $1,000.
- Percentages are whole numbers. Above 0 and under 1 is "under 1%". Above 99 and under 100 is "over 99%".
- Sentences for no claims, too few, Connecticut and the split Alaska areas are in `site/js/rules.js`.

## Limits

County averages hide variation inside a county. Modeled loss is not observed loss, and the two measures are never compared. NRI 1.20 flood modeling is new, so do not compare with earlier versions. Building value is replacement value. One storm can be most of 30 years. Claims with no county count nationally only. The county code is the claim's primary county. Prices are national producer prices.

## Design

The page uses the house kit from the Peak Business Calculator: warm paper, near-black ink, Source Serif 4 and IBM Plex Sans, one brick accent (`#9c2f1f`). Fonts and D3 are served from `site/vendor/`. The page makes no request to another site.

### Class colors

Both map views use the same five classes. They run from pale to brick, the highest loss. The ramp is one hue, so lightness carries the order. The other fills are:

- Too few to call: a light neutral.
- No claims paid: white with a thin border (`--none-edge`).
- Not available: a hatch, never a fill.

In dark mode the ramp runs from dim to bright, so the highest class is still the most visible against the dark page.

| Token | Light | Dark |
|---|---|---|
| `--k0` | `#f0e2c9` | `#3b362c` |
| `--k1` | `#e6bd92` | `#5c4636` |
| `--k2` | `#d68c63` | `#86533f` |
| `--k3` | `#bd5c3c` | `#b8644a` |
| `--k4` | `#9c2f1f` | `#e07a62` |
| `--few` | `#e4e4de` | `#2c2b27` |
| `--none` | `#ffffff` | `#16150f` |
| `--none-edge`, `--na` | `#8a8478` | `#7a7468` |

Print always uses the light colors.

### Checks (2026-12-13)

Contrast is the WCAG ratio against the page color (`#f6f1e7` light, `#16150f` dark). Color difference is CIELAB distance (delta E) between neighboring classes. Color-vision checks use the Machado 2009 simulation at full severity.

- Light ramp against paper: 1.14, 1.55, 2.39, 3.92, 6.57. The two palest classes sit close to the paper, so the map (Task 7) must draw each county with a thin outline in the paper color, and the legend swatches carry a border.
- Dark ramp against paper: 1.52, 2.08, 2.89, 4.32, 6.21.
- Lightness is strictly ordered in both modes, so the order reads without hue.
- Neighboring classes differ by delta E 16 to 22 in light mode and 12 to 19 in dark mode with normal vision.
- Under protanopia, deuteranopia and tritanopia, neighbors differ by delta E 13.6 to 23.5 in light mode and 9.1 to 21.0 in dark mode. Lightness stays in order in all three.
- Too few to call against the palest class: delta E 11.2 in light mode, 6.9 in dark mode. The dark pair is close. The legend and the hover text name the class, and the map outline keeps shapes apart, so color is never the only signal.
- The no-claims border (`#8a8478`) has contrast 3.30 against the light page and 3.94 against the dark page. The hatch lines use the same colors.
- Brick on paper is 6.57 in light mode and the dark accent is 6.21, both above the 4.5 needed for text.

No text is set in a class color. Every class is also named in the legend and in the hover text.
