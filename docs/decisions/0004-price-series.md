# 0004. Price series

Date: 2026-12-13

## Context

Owners ask what insurance costs. No public series gives the price any county pays. The Bureau of Labor Statistics publishes national producer prices for insurance premiums, which show the direction of prices and nothing about a county.

## Decision

Three monthly series come from the BLS public API v1, which needs no key:

| Key | Series | Meaning |
|---|---|---|
| commercial | `PCU9241269241265` | Producer Price Index, premiums for commercial multiple peril insurance |
| homeowners | `PCU9241269241262` | Producer Price Index, premiums for homeowners insurance |
| cpi | `CUUR0000SA0` | Consumer Price Index for all urban consumers, all items |

Each series is indexed to its June 1998 value, set to 100, which is the PPI base month. The chart runs from June 1998 to the latest month all three series share. CPI-U also supplies the constant dollars in decision 0002. Its annual average is the mean of 12 months.

The chart is titled "Insurance prices, national. Not a cost for any county." The source line reads: Source: U.S. Bureau of Labor Statistics, Producer Price Index and Consumer Price Index.

## Consequences

- The chart can show prices rising faster or slower than consumer prices. It cannot show what any owner pays.
- A property's insurance cost comes from its own policy.
- BLS limits v1 requests to 10 years each. The pipeline fetches in spans and caches each reply.
