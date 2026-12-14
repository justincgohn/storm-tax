# 0001. Measures and classes

Date: 2026-12-13

## Context

The old page added modeled loss, deaths valued in dollars, and flood payouts into one headline. Those are different things. The rebuild shows three measures and keeps them apart.

## Decision

Modeled building loss comes from the FEMA National Risk Index (NRI), version 1.20, county table. For county C:

- Loss is `EAL_VALB`, expected annual loss to buildings, all 18 hazards, in dollars.
- Value is `BUILDVALUE`, FEMA's building replacement value, in dollars.
- Rate is `EAL_VALB / BUILDVALUE x 1,000,000`, in dollars a year per $1 million of building value.
- The county set is the 3,144 counties of the states and DC that match NRI `STCOFIPS` where `STATEFIPS <= '56'`.
- The national rate is the sum of `EAL_VALB` over the sum of `BUILDVALUE`, never an average of county rates.

Paid flood claims come from the OpenFEMA NFIP Redacted Claims file, loss years 1996 to 2025, in 2025 dollars. The claims rate is the 30-year average paid divided by `BUILDVALUE`, times 1,000,000. National insurance prices come from BLS series and are not tied to any county.

The page never compares modeled loss with paid claims. They cover different hazards, different buildings and different dollars.

Map classes, first set, confirmed in Task 5. A value equal to a cut goes to the higher class.

| View | Cuts | Classes |
|---|---|---|
| Modeled | 1,000, 1,500, 2,000, 3,000 | Under $1,000; $1,000 to $1,500; $1,500 to $2,000; $2,000 to $3,000; $3,000 and over |
| Claims | 5, 25, 100, 500 | Under $5; $5 to $25; $25 to $100; $100 to $500; $500 and over |

The claims view adds three more fills: No claims paid, Too few to call (fewer than 50 paid claims in the window) and Not available. The five classes run from pale to brick in both views.

A county's decile is its rank by modeled rate among the 3,144 counties, shown as a tenth and never as an exact percentile.

## Consequences

- A reader sees three separate numbers and no verdict that blends them.
- The cuts come from the first look at the data and may move in Task 5. A later change is recorded here.
- Rate per $1 million of building value lets a small county and a large one be read on the same scale.
- Replacement value is not market value. The methodology page says so.
