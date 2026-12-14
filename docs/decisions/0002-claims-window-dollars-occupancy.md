# 0002. Claims window, constant dollars and occupancy codes

Date: 2026-12-13

## Context

The NFIP claims file holds every paid and unpaid claim since 1978. Loss years before the 1990s are thin, and 2026 is not finished. Dollars from different years cannot be added without a price adjustment. The file also marks each claim as residential or not, by a numeric code.

## Decision

Window. Loss years 1996 to 2025, 30 full years, by `yearOfLoss`. Claims before 1996 and in 2026 are left out. The methodology page gives the share left out before 1996.

Paid. `amountPaidOnBuildingClaim + amountPaidOnContentsClaim + amountPaidOnIncreasedCostOfComplianceClaim`, with a null counted as 0. A paid claim is a row where Paid is over 0.

Constant dollars. Each claim's Paid is multiplied by the CPI-U 2025 annual average divided by the CPI-U annual average of its loss year. CPI-U is BLS series `CUUR0000SA0`. The annual average is the mean of the 12 monthly values, periods `M01` to `M12`, never `M13`. A window year without 12 months fails the build. Amounts are written "2025 dollars".

Occupancy. The OpenFEMA `occupancyType` codes, as summarized from the data dictionary:

| Code | Meaning | Group |
|---|---|---|
| 1 | Single family | Residential |
| 2 | Two to four unit residential | Residential |
| 3 | Residential, more than four units | Residential |
| 4 | Non-residential | Non-residential |
| 6 | Non-residential business | Non-residential |
| 11 | Single family residential | Residential |
| 12 | Residential, two to four units | Residential |
| 13 | Residential, more than four units | Residential |
| 14 | Residential manufactured or mobile home | Residential |
| 15 | Non-residential manufactured or mobile | Left out of the non-residential set |
| 16 | Residential condominium association | Residential |
| 17 | Non-residential (other) | Non-residential |
| 18 | Non-residential business (newer code) | Non-residential |
| 19 | Non-residential other | Non-residential |

The non-residential set is `{4, 6, 17, 18, 19}`. The non-residential share of a county is Paid on those codes divided by all Paid.

The code list is taken from the OpenFEMA data dictionary as summarized here. It was not checked against the live dictionary in this task.

## Consequences

- The 30-year average divides by 30 for every county, so a county with no claims in a year counts a zero for that year.
- CPI-U moves the dollars of every year to 2025. A refresh moves the window and the dollar year forward together.
- Open note: code 15, a manufactured non-residential building, is not in the plan's non-residential set. Its claims count as residential in the share. This should be checked against the dictionary and the size of code 15 in the data before the methodology page is written.
