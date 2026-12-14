from pathlib import Path

import pytest

from stormtax import claims, config, geography
from stormtax.geography import UnknownCounty

REAL = config.CACHE_DIR / "NfipClaimsV3.parquet"
NRI_REAL = config.CACHE_DIR / "nri" / "NRI_Table_Counties.csv"

SET = frozenset(
    ["42029", "42101", "02158", "46102", "51019", "12086", "48301", "02063", "02066",
     "02195", "02275", "01001"] + sorted(config.CT_REGIONS)
)
FLAT = {y: 1.0 for y in claims.YEARS}
VALUES = {fips: 1_000_000_000.0 for fips in SET}


def run(claims_file, rows, factor=None, county_set=SET):
    path = claims_file(rows)
    return claims.read(path, county_set, factor or FLAT, VALUES)


def row(year=2000, county="42029", occ=1, b=100, c=0, i=0):
    return (year, county, occ, b, c, i)


def test_paid_sums_three_fields_nulls_zero(claims_file):
    counties, _, _ = run(claims_file, [row(b=100, c=20, i=3), row(b=None, c=None, i=7)])
    block = counties["42029"]
    assert block["n"] == 2
    assert block["y"][2000 - 1996] == 130


def test_zero_paid_not_a_claim(claims_file):
    counties, national, _ = run(
        claims_file, [row(b=0, c=0, i=0), row(b=None, c=None, i=None), row(b=-5), row(b=10)]
    )
    assert counties["42029"]["n"] == 1
    assert national["n"] == 1


def test_window_excludes_1995_and_2026(claims_file):
    counties, national, summary = run(
        claims_file, [row(year=1995), row(year=2026), row(year=1996), row(year=2025)]
    )
    assert counties["42029"]["n"] == 2
    assert counties["42029"]["y"][0] == 100 and counties["42029"]["y"][-1] == 100
    assert national["n"] == 2
    assert summary["rows"] == 2


def test_constant_dollars(claims_file):
    factor = {**FLAT, 2000: 2.0}
    counties, national, _ = run(claims_file, [row(year=2000, b=100), row(year=2001, b=100)], factor)
    y = counties["42029"]["y"]
    assert y[2000 - 1996] == 200 and y[2001 - 1996] == 100
    assert national["y"][2000 - 1996] == 200


def test_largest_year_tie_earliest(claims_file):
    counties, _, _ = run(claims_file, [row(year=2010, b=50), row(year=2003, b=50), row(year=2020, b=10)])
    block = counties["42029"]
    assert block["ly"] == 2003
    assert block["ls"] == 45.5


def test_nonres_share(claims_file):
    rows = [row(occ=4, b=100), row(occ=18, b=100), row(occ=1, b=100), row(occ=11, b=100)]
    counties, national, _ = run(claims_file, rows)
    assert counties["42029"]["nr"] == 50.0
    assert national["nr"] == 50.0


def test_null_occupancy_is_residential_side(claims_file):
    counties, _, _ = run(claims_file, [row(occ=None, b=100), row(occ=4, b=100)])
    assert counties["42029"]["nr"] == 50.0


def test_too_few_under_50(claims_file):
    rows = [row(county="42029") for _ in range(49)] + [row(county="42101") for _ in range(50)]
    counties, _, _ = run(claims_file, rows)
    assert counties["42029"]["k"] == "few"
    assert counties["42101"]["k"] in (0, 1, 2, 3, 4)
    assert isinstance(counties["42101"]["k"], int)


def test_class_from_rate(claims_file):
    # 50 claims of $1,000,000 in one year, value $1 billion: avg 50e6/30, rate = 1666.67 per $1M
    rows = [row(b=1_000_000) for _ in range(50)]
    counties, _, _ = run(claims_file, rows)
    assert counties["42029"]["rate"] == 1666.67
    assert counties["42029"]["k"] == 4


def test_no_claims_county(claims_file):
    counties, _, _ = run(claims_file, [row()])
    block = counties["48301"]
    assert block["y"] == [0] * 30
    assert block["n"] == 0 and block["k"] == "none"
    assert block["ly"] is None and block["ls"] is None and block["nr"] is None
    assert block["avg"] == 0


def test_recodes(claims_file):
    rows = [row(county="02270"), row(county="46113"), row(county="51515"), row(county="12025")]
    counties, _, summary = run(claims_file, rows)
    for target in ("02158", "46102", "51019", "12086"):
        assert counties[target]["n"] == 1
    assert set(summary["recodes"]) == set(config.RECODES)
    assert summary["recodes"]["12025"]["n"] == 1 and summary["recodes"]["12025"]["paid"] == 100


def test_recode_adds_to_existing_county(claims_file):
    counties, _, _ = run(claims_file, [row(county="12025"), row(county="12086")])
    assert counties["12086"]["n"] == 2


def test_connecticut_not_available(claims_file):
    counties, national, summary = run(claims_file, [row(county="09001", b=70), row(county="09003", b=30)])
    for fips in config.CT_REGIONS:
        assert counties[fips] == {"na": "connecticut"}
    assert summary["connecticut"]["paid"] == 100
    assert summary["connecticut"]["n"] == 2
    assert national["n"] == 2


def test_alaska_split(claims_file):
    counties, _, summary = run(claims_file, [row(county="02261", b=40)])
    assert counties["02063"] == {"na": "alaska_split"}
    assert counties["02066"] == {"na": "alaska_split"}
    assert counties["02195"]["n"] == 0 and "na" not in counties["02195"]
    assert summary["unallocable"]["02261"]["paid"] == 40
    assert summary["unallocable"]["02280"]["n"] == 0


def test_alaska_zero_paid_old_code_does_not_split(claims_file):
    counties, _, _ = run(claims_file, [row(county="02261", b=0)])
    assert "na" not in counties["02063"]


def test_null_code_national_only(claims_file):
    counties, national, summary = run(claims_file, [row(county=None, b=60), row(county=None, b=0)])
    assert sum(b["n"] for b in counties.values() if "n" in b) == 0
    assert national["n"] == 1
    assert national["no_county"] == {"n": 1, "paid": 60}
    assert summary["no_county"]["rows"] == 2


def test_territory_dropped_counted(claims_file):
    counties, national, summary = run(claims_file, [row(county="72001", b=80)])
    assert all(b.get("n", 0) == 0 for b in counties.values())
    assert national["n"] == 1
    assert national["territories"] == {"n": 1, "paid": 80}
    assert summary["territories"]["n"] == 1


def test_unknown_code_fails(claims_file):
    with pytest.raises(UnknownCounty, match="99999"):
        run(claims_file, [row(county="99999")])


def test_national_from_rows_not_sum(claims_file):
    rows = [row(county="42029", b=100.4), row(county="42101", b=100.4), row(county=None, b=100.4)]
    counties, national, _ = run(claims_file, rows)
    county_sum = sum(b["y"][4] for b in counties.values() if "y" in b)
    assert county_sum == 200
    assert national["y"][4] == 301


@pytest.mark.skipif(not REAL.exists(), reason="claims parquet not cached")
def test_real_file():
    from stormtax import nri

    cset = geography.county_set()
    if NRI_REAL.exists():
        values = {k: v["value"] for k, v in nri.read(NRI_REAL).items()}
    else:
        values = {k: 1e9 for k in cset}
    counties, national, summary = claims.read(REAL, cset, FLAT, values)
    assert len(counties) == 3144
    assert counties["42029"]["n"] == 1207
    assert counties["12086"]["n"] == 30710
    assert counties["48201"]["n"] == 110195
    nominal = {k: sum(counties[k]["y"]) for k in ("42029", "12086", "48201")}
    assert abs(nominal["42029"] - 34_947_747) <= 15
    assert abs(nominal["12086"] - 698_426_505) <= 15
    assert abs(nominal["48201"] - 8_300_596_396) <= 15
    assert summary["rows"] == 1_937_662
    assert summary["no_county"]["rows"] == 10_867
