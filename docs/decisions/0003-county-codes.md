# 0003. County codes in the claims

Date: 2026-12-13

## Context

The claims file carries the county code of the property, as FEMA reports it. Codes changed over 30 years, Connecticut changed its county equivalents, and about 2.3% of all rows in the file (62,426 of 2,731,064) have no county; inside the 1996 to 2025 window it is 0.6%. The map uses the 3,144-county set copied from the Peak Business Calculator, with the nine Connecticut planning regions.

## Decision

| Code | Handling |
|---|---|
| Null | National figure only. The build prints the count and dollars. |
| Connecticut 09001 to 09015 (old counties) | The planning regions do not nest in the old counties. Connecticut claims are Not available by county, with the statewide total in the note. |
| 02270 Wade Hampton | Recoded to 02158 Kusilvak. |
| 02261 Valdez-Cordova (split 2019) | Not allocable. 02063 and 02066 are Not available for claims. |
| 02280 Wrangell-Petersburg (split 2008) | Not allocable. 02195 and 02275 are Not available for claims if any 02280 claim falls in the window. |
| 46113 Shannon SD | Recoded to 46102. |
| 51515 Bedford city VA | Recoded to 51019. |
| 12025 Dade FL | Recoded to 12086. |
| Territory codes (60, 66, 69, 72, 78) | Dropped from counties, kept in the national figure, counted in the build summary. |

Any other code not in the county set and not in this table fails the build with `geography.UnknownCounty`, naming the code. The first full build fills in any further legacy codes it reports, and they are added here.

## Consequences

- A new code change stops the build instead of dropping rows without notice.
- Connecticut shows hatch on the claims map, with a note. The modeled view is not affected.
- The national claims figure counts every row in the window, so it is larger than the sum of county figures.
- The two Alaska rules apply only where a paid claim in the window carries the old code.
