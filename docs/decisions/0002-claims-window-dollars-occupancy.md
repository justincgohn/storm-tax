# 0002. Claims window, constant dollars and occupancy codes

Date: 2026-12-13

## Context

The NFIP claims file holds every paid and unpaid claim since 1978. Loss years before the 1990s are thin, and 2026 is not finished. Dollars from different years cannot be added without a price adjustment. The file also marks each claim as residential or not, by a numeric code.

## Decision

Window. Loss years 1996 to 2025, 30 full years, by `yearOfLoss`. Claims before 1996 and in 2026 are left out. The methodology page gives the share left out before 1996.

Paid. `amountPaidOnBuildingClaim + amountPaidOnContentsClaim + amountPaidOnIncreasedCostOfComplianceClaim`, with a null counted as 0. A paid claim is a row where Paid is over 0.

Constant dollars. Each claim's Paid is multiplied by the CPI-U 2025 annual average divided by the CPI-U annual average of its loss year. CPI-U is BLS series `CUUR0000SA0`. The annual average is the mean of the 12 monthly values, periods `M01` to `M12`, never `M13`. A window year without 12 months fails the build. Amounts are written "2025 dollars".

Occupancy. The `occupancyType` labels below are the official OpenFEMA field description for NfipClaims v3, fetched 2026-12-13 from `https://www.fema.gov/api/open/v1/OpenFemaDataSetFields?$filter=name eq 'occupancyType'`. The dictionary notes that 2-digit codes are for Risk Rating 2.0 policies.

| Code | Official label | Group |
|---|---|---|
| 1 | Single family residence | Residential |
| 2 | 2 to 4 unit residential building | Residential |
| 3 | Residential building with more than 4 units | Residential |
| 4 | Non-residential building | Non-residential |
| 6 | Non Residential - Business | Non-residential |
| 11 | Single-family residential building with the exception of a mobile home or a single residential unit within a multi unit building | Residential |
| 12 | A residential non-condo building with 2, 3, or 4 units seeking insurance on all units | Residential |
| 13 | A residential non-condo building with 5 or more units seeking insurance on all units | Residential |
| 14 | Residential mobile/manufactured home | Residential |
| 15 | Residential condo association seeking coverage on a building with one or more units | Residential |
| 16 | Single residential unit within a multi-unit building | Residential |
| 17 | Non-residential mobile/manufactured home | Non-residential |
| 18 | A non-residential building | Non-residential |
| 19 | A non-residential unit within a multi-unit building | Non-residential |

The non-residential set is `{4, 6, 17, 18, 19}`. The non-residential share of a county is Paid on those codes divided by all Paid.

## Consequences

- The 30-year average divides by 30 for every county, so a county with no claims in a year counts a zero for that year.
- CPI-U moves the dollars of every year to 2025. A refresh moves the window and the dollar year forward together.
- The non-residential set comes straight from the dictionary labels above.
