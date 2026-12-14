"""Hand checks against the built data files. Skipped when the files or caches are missing."""

import json

import duckdb
import pytest

from stormtax import claims, config, measure

META = config.SITE_DATA / "meta.json"
COUNTIES = config.SITE_DATA / "counties.json"
NATIONAL = config.SITE_DATA / "national.json"
PARQUET = config.CACHE_DIR / "NfipClaimsV3.parquet"
BLS_CPI = config.CACHE_DIR / "bls-CUUR0000SA0-1996-2005.json"

pytestmark = pytest.mark.skipif(
    not (META.is_file() and COUNTIES.is_file() and NATIONAL.is_file() and PARQUET.is_file()),
    reason="built data files or cached claims are missing",
)


@pytest.fixture(scope="module")
def counties():
    return json.loads(COUNTIES.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def national():
    return json.loads(NATIONAL.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def meta():
    return json.loads(META.read_text(encoding="utf-8"))


def nominal(code):
    """Nominal paid for one county code straight from the parquet, no CPI."""
    paid = (
        "coalesce(amountPaidOnBuildingClaim,0) + coalesce(amountPaidOnContentsClaim,0)"
        " + coalesce(amountPaidOnIncreasedCostOfComplianceClaim,0)"
    )
    codes = [code] + [old for old, new in config.RECODES.items() if new == code]
    lst = ", ".join(f"'{c}'" for c in codes)
    sql = (
        f"SELECT count(*), sum(p) FROM (SELECT {paid} AS p FROM read_parquet('{PARQUET}') "
        f"WHERE yearOfLoss BETWEEN 1996 AND 2025 AND countyCode IN ({lst})) WHERE p > 0"
    )
    return duckdb.connect().execute(sql).fetchone()


# fips, stored modeled rate (2 decimals), claims, nominal paid as rounded in the brief.
# Brief rates: 760.7, 1,650.6, 1,900.9. Miami-Dade stores 1650.65, a half-way case
# whose one-decimal form depends on the rounding rule, so the test pins two decimals.
HAND = [
    ("42029", 760.72, 1207, 34.9e6),
    ("12086", 1650.65, 30710, 698.4e6),
    ("48201", 1900.87, 110195, 8.30e9),
]


@pytest.mark.parametrize("fips,rate,n,paid", HAND)
def test_hand_checks(counties, fips, rate, n, paid):
    rec = counties[fips]
    assert rec["m"]["rate"] == rate
    assert rec["c"]["n"] == n
    count, total = nominal(fips)
    assert count == n
    assert abs(float(total) - paid) / paid < 0.005  # figures in the brief are rounded


def test_chester_loss(counties):
    assert round(counties["42029"]["m"]["loss"] / 1e6, 1) == 124.6


def test_every_county_and_class(counties):
    assert len(counties) == 3144
    for rec in counties.values():
        assert rec["m"]["k"] == measure.class_of(rec["m"]["rate"], config.MODELED_CUTS)
        c = rec["c"]
        if "na" in c:
            continue
        assert len(c["y"]) == 30
        assert c["k"] == measure.claims_class(c["n"], c["rate"])


def test_connecticut_note(meta, national):
    ct = [f for f, r in meta["not_available"].items() if r == "connecticut"]
    assert sorted(ct) == sorted(config.CT_REGIONS)
    assert 6.5e8 < meta["notes"]["connecticut_paid"] < 6.9e8


def test_bls_uncollected_note(meta):
    assert meta["notes"]["bls_uncollected"] == ["2025-10"]


def test_national_claims(national):
    c = national["claims"]
    assert len(c["y"]) == 30 and all(v > 0 for v in c["y"])
    assert c["no_county"]["n"] > 0
    assert national["modeled"]["loss"] > 0
