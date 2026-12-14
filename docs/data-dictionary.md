# Data dictionary

Files in `site/data/`, written by `uv run python -m stormtax build`. JSON, UTF-8, compact, no NaN.

## meta.json

| Field | Meaning |
|---|---|
| `generated` | Build date. |
| `window` | `[1996, 2025]`, the claims loss years. |
| `dollar_year` | 2025. Claims dollars are in this year's dollars. |
| `classes` | Class cuts: `modeled` and `claims`. |
| `too_few` | 50. Fewer paid claims than this is "Too few to call". |
| `hazards` | `[{code, label}]` for the 18 NRI hazards, in NRI file order. Index order of every `hz` array. |
| `names` | `{fips: [county name, state]}` for the 3,144 counties. |
| `not_available` | `{fips: "connecticut" or "alaska_split"}`. |
| `notes.connecticut_paid` | Statewide paid total of Connecticut's old counties, 2025 dollars. |
| `sources` | Publisher, series, version, date and address for NRI, claims and BLS. |

## national.json

- `modeled`: `loss`, `value`, `rate`, `hz` (per hazard, whole dollars).
- `claims`: `y` (30 yearly paid values, 2025 dollars), `n` paid claims, `avg`, `ly` largest year, `ls` its share (%), `nr` non-residential share (%), `no_county` and `territories` as `{n, paid}`.
- `prices`: `months` (`YYYY-MM`) and `series` (`commercial`, `homeowners`, `cpi`), each indexed to June 1998 = 100, one decimal.

## counties.json

Keyed by 5-digit FIPS, every county in the set.

- `m` (modeled): `loss` (EAL_VALB), `value` (BUILDVALUE), `rate`, `d` tenth 0 to 9, `k` class 0 to 4, `hz`.
- `c` (claims): `y` (30 values), `n`, `avg`, `rate`, `ly`, `ls`, `nr`, `k` (0 to 4, `"few"` or `"none"`). `ly`, `ls` and `nr` are null when `n` is 0. A county whose claims cannot be placed has only `{"na": "connecticut" | "alaska_split"}`.

## Hand checks

Checked against the source files on 2026-12-13.

| County | Check |
|---|---|
| Chester, PA 42029 | Modeled rate 760.7, building loss $124.6 million. 1,207 paid claims in the window, $34.9 million nominal. |
| Miami-Dade, FL 12086 | Modeled rate 1,650.6. 30,710 paid claims, $698.4 million nominal. |
| Harris, TX 48201 | Modeled rate 1,900.9. 110,195 paid claims, $8.30 billion nominal. |
| Nation | 10,867 of 1,937,662 window rows have no county code. |
