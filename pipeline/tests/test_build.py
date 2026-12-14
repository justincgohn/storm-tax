import json
from pathlib import Path

import pytest

from stormtax import build, claims, config, nri
from stormtax.measure import class_of

FIXTURE = Path(__file__).parent / "fixtures" / "nri_small.csv"
FLAT = {y: 1.0 for y in claims.YEARS}
HAZARDS = [{"code": h, "label": h.title()} for h in config.HAZARDS]
PRICES = {"months": ["1998-06"], "series": {"commercial": [100.0], "homeowners": [100.0], "cpi": [100.0]}}


def names(rows):
    return {fips: (f"County {fips}", "XX") for fips in rows}


def claim_rows(extra=(), years=claims.YEARS):
    base = [(y, "42029", 1, 1000, 0, 0) for y in years]
    return base + list(extra)


def make(claims_file, rows=None, nri_rows=None, cpi=None):
    nri_rows = nri_rows or nri.read(FIXTURE)
    values = {f: r["value"] for f, r in nri_rows.items()}
    path = claims_file(rows if rows is not None else claim_rows())
    out = claims.read(path, frozenset(nri_rows), FLAT, values)
    return build.assemble(
        nri_rows, out, PRICES, cpi or FLAT,
        hazards=HAZARDS, names=names(nri_rows), generated="2026-12-13",
    )


def test_every_county_present(claims_file):
    meta, national, counties = make(claims_file)
    assert set(counties) == {"01001", "42029", "12086", "48301", "56045"}
    assert set(meta["names"]) == set(counties)
    for rec in counties.values():
        assert set(rec) == {"m", "c"}
        assert set(rec["m"]) == {"loss", "value", "rate", "d", "k", "hz"}


def test_national_modeled_zero_fails(claims_file, tmp_path):
    rows = nri.read(FIXTURE)
    for r in rows.values():
        r["loss"] = 0
    with pytest.raises(build.BuildError, match="modeled loss"):
        make(claims_file, nri_rows=rows)


def test_national_paid_year_zero_fails(claims_file):
    rows = claim_rows(years=[y for y in claims.YEARS if y != 2010])
    with pytest.raises(build.BuildError, match="2010"):
        make(claims_file, rows=rows)


def test_missing_cpi_year_fails(claims_file):
    cpi = {y: 1.0 for y in claims.YEARS if y != 2003}
    with pytest.raises(build.BuildError, match="2003"):
        make(claims_file, cpi=cpi)


def test_stored_classes_match_measure(claims_file):
    _, _, counties = make(claims_file)
    for rec in counties.values():
        assert rec["m"]["k"] == class_of(rec["m"]["rate"], config.MODELED_CUTS)
        c = rec["c"]
        if "na" not in c and isinstance(c["k"], int):
            assert c["k"] == class_of(c["rate"], config.CLAIMS_CUTS)
    assert counties["42029"]["c"]["n"] == 30
    assert counties["42029"]["c"]["k"] == "few"
    assert counties["01001"]["c"]["k"] == "none"


def test_decile_uses_rounded_rate(claims_file):
    _, _, counties = make(claims_file)
    # 12086 and 56045 both round to 2000.00, so they tie and share a decile.
    assert counties["12086"]["m"]["rate"] == counties["56045"]["m"]["rate"]
    assert counties["12086"]["m"]["d"] == counties["56045"]["m"]["d"] == 7
    assert counties["48301"]["m"]["d"] == 0


def test_na_counties_in_meta(claims_file):
    rows = claim_rows([(2000, "02261", 1, 40, 0, 0)])
    nri_rows = nri.read(FIXTURE)
    values = {f: r["value"] for f, r in nri_rows.items()}
    # Add the Alaska successors and a Connecticut region to the county set.
    base = nri_rows["01001"]
    for fips in ("02063", "02066", "09110"):
        nri_rows[fips] = dict(base)
        values[fips] = base["value"]
    path = claims_file(rows)
    out = claims.read(path, frozenset(nri_rows), FLAT, values)
    meta, _, counties = build.assemble(
        nri_rows, out, PRICES, FLAT, hazards=HAZARDS, names=names(nri_rows), generated="x"
    )
    assert meta["not_available"] == {
        "02063": "alaska_split", "02066": "alaska_split", "09110": "connecticut"
    }
    assert counties["09110"]["c"] == {"na": "connecticut"}
    assert meta["notes"]["connecticut_paid"] == 0


def test_connecticut_paid_from_data(claims_file):
    rows = claim_rows([(2000, "09001", 1, 70, 0, 0), (2000, "09003", 1, 30, 0, 0)])
    meta, national, _ = make(claims_file, rows=rows)
    assert meta["notes"]["connecticut_paid"] == 100
    assert national["claims"]["n"] == 32


def test_zero_building_value_does_not_crash(claims_file):
    path = claims_file(claim_rows())
    counties, _, _ = claims.read(path, frozenset(["42029"]), FLAT, {"42029": 0})
    assert counties["42029"]["rate"] is None
    assert counties["42029"]["k"] == "few"


def test_write_is_compact_sorted_and_stable(claims_file, tmp_path):
    meta, national, counties = make(claims_file)
    sizes = build.write(meta, national, counties, tmp_path)
    first = {n: (tmp_path / f"{n}.json").read_bytes() for n in sizes}
    meta2 = json.loads(json.dumps(meta))
    meta2["generated"] = "2099-01-01"
    meta2["sources"]["bls"]["retrieved"] = "2099-01-01"
    build.write(meta2, national, counties, tmp_path)
    for n, data in first.items():
        assert (tmp_path / f"{n}.json").read_bytes() == data
        assert b"\n" not in data and b": " not in data
        assert sizes[n] == len(data)
    assert json.loads(first["meta"])["generated"] == "2026-12-13"


def test_hazard_labels_real_order():
    path = config.CACHE_DIR / "nri" / "NRI_HazardInfo.csv"
    if not path.is_file():
        pytest.skip("NRI hazard table not cached")
    labels = build.hazard_labels(path)
    assert [h["code"] for h in labels] == list(config.HAZARDS)
    assert labels[0] == {"code": "AVLN", "label": "Avalanche"}


# ---- ensure_sources: download missing FEMA files (spec 7.1) ----

import zipfile


@pytest.fixture
def cache(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(build, "NRI_FILE", tmp_path / "nri" / "NRI_Table_Counties.csv")
    monkeypatch.setattr(build, "HAZARD_FILE", tmp_path / "nri" / "NRI_HazardInfo.csv")
    monkeypatch.setattr(build, "CLAIMS_FILE", tmp_path / "NfipClaimsV3.parquet")
    return tmp_path


def make_zip(path):
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("NRI_Table_Counties.csv", "a,b\n1,2\n")
        z.writestr("NRI_HazardInfo.csv", "x,y\n")


def fake_fetch(calls, zip_builder=make_zip):
    def fetch(url, cache_key, **kw):
        calls.append((url, cache_key))
        path = config.CACHE_DIR / cache_key
        if cache_key.endswith(".zip"):
            zip_builder(path)
        else:
            path.write_bytes(b"parquet")
        return path

    return fetch


def test_missing_claims_file_is_fetched(cache, monkeypatch):
    for f in (build.NRI_FILE, build.HAZARD_FILE):
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("x")
    calls = []
    monkeypatch.setattr(build.http, "fetch_to_file", fake_fetch(calls))
    build.ensure_sources()
    assert calls == [(config.CLAIMS_URL, "NfipClaimsV3.parquet")]
    assert build.CLAIMS_FILE.is_file()


def test_present_files_are_not_fetched(cache, monkeypatch):
    build.CLAIMS_FILE.write_bytes(b"p")
    for f in (build.NRI_FILE, build.HAZARD_FILE):
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("x")

    def boom(*a, **k):
        raise AssertionError("fetch called")

    monkeypatch.setattr(build.http, "fetch_to_file", boom)
    build.ensure_sources()


def test_zip_is_extracted_to_both_csvs(cache, monkeypatch):
    build.CLAIMS_FILE.write_bytes(b"p")
    calls = []
    monkeypatch.setattr(build.http, "fetch_to_file", fake_fetch(calls))
    build.ensure_sources()
    assert calls == [(config.NRI_ZIP_URL, "NRI_Table_Counties.zip")]
    assert build.NRI_FILE.read_text() == "a,b\n1,2\n"
    assert build.HAZARD_FILE.read_text() == "x,y\n"


def test_fetch_error_names_the_url(cache, monkeypatch):
    def refuse(url, cache_key, **kw):
        raise OSError("HTTP Error 403: Forbidden")

    monkeypatch.setattr(build.http, "fetch_to_file", refuse)
    with pytest.raises(build.BuildError, match="by hand") as err:
        build.ensure_sources()
    assert config.CLAIMS_URL in str(err.value)
