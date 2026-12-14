"""Paths, identity, sources, window, cuts and county code rules."""

from __future__ import annotations

from pathlib import Path

CACHE_DIR = Path.home() / "Library" / "Caches" / "storm-tax"

# <repo root>/site/data, found from this file, not the working directory.
SITE_DATA = Path(__file__).resolve().parents[2] / "site" / "data"

USER_AGENT = "CRE-data-research-script"

NRI_URL = "https://hazards.fema.gov/nri/data-resources"
NRI_ZIP_URL = "https://www.fema.gov/about/reports-and-data/openfema/nri/v120/NRI_Table_Counties.zip"
CLAIMS_URL = "https://www.fema.gov/about/reports-and-data/openfema/v3/NfipClaimsV3.parquet"
BLS_URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/"

# Claims loss years, first to last, both included: 30 full years.
WINDOW = (1996, 2025)
DOLLAR_YEAR = 2025

# Map class cuts. A value equal to a cut goes to the higher class.
MODELED_CUTS = (1000, 1500, 2000, 3000)  # dollars a year per $1 million of building value
CLAIMS_CUTS = (5, 25, 100, 500)

# Fewer paid claims than this in the window: too few to call.
TOO_FEW = 50

# NRI hazard prefixes, in the order the site shows them.
HAZARDS = (
    "AVLN", "CFLD", "CWAV", "DRGT", "ERQK", "HAIL", "HWAV", "HRCN", "ISTM",
    "IFLD", "LNDS", "LTNG", "SWND", "TRND", "TSUN", "VLCN", "WFIR", "WNTW",
)

# OpenFEMA occupancyType codes counted as non-residential (decision 0002).
NONRES = frozenset({4, 6, 17, 18, 19})

# Claim county codes that are recoded to the code the shapes use.
RECODES = {"02270": "02158", "46113": "46102", "51515": "51019", "12025": "12086"}

# Connecticut: claims use the old counties, the shapes use the planning regions.
CT_OLD = frozenset(f"090{n:02d}" for n in range(1, 16, 2))
CT_REGIONS = frozenset(f"091{n}0" for n in range(1, 10))

# Old Alaska codes whose claims cannot be placed in a successor county.
# If any paid claim in the window has the old code, the successors are not available.
UNALLOCABLE = {"02261": ("02063", "02066"), "02280": ("02195", "02275")}

# State prefixes of territories: kept in the national figure, left off the map.
TERRITORIES = ("60", "66", "69", "72", "78")

# BLS series: two Producer Price Index series and CPI-U (all items, not seasonally adjusted).
SERIES = {
    "commercial": "PCU9241269241265",
    "homeowners": "PCU9241269241262",
    "cpi": "CUUR0000SA0",
}

# Months BLS did not collect (no October 2025 CPI because of the federal shutdown); BLS averaged the 11 published months.
BLS_UNCOLLECTED = frozenset({"2025-10"})
