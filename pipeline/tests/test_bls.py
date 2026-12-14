import json
import os
from pathlib import Path

import pytest

from stormtax import bls, config

FIX = Path(__file__).parent / "fixtures"


def load(name):
    return json.loads((FIX / name).read_text())


class Fake:
    """Stands in for http.post_json. Records each request, answers from a fixture."""

    def __init__(self, *names):
        self.names = list(names)
        self.calls = []

    def __call__(self, url, body, cache_name, max_age_days=None):
        self.calls.append((url, body, cache_name))
        return load(self.names[min(len(self.calls) - 1, len(self.names) - 1)])


@pytest.fixture
def series():
    fake = Fake("bls_span_a.json", "bls_span_b.json")
    return bls.monthly("TEST1", 2000, 2012, fetch=fake)


def test_spans_at_most_ten_years():
    fake = Fake("bls_span_b.json")
    bls.monthly("TEST1", 1996, 2026, fetch=fake)
    assert len(fake.calls) == 4
    spans = [(c[1]["startyear"], c[1]["endyear"]) for c in fake.calls]
    assert spans == [("1996", "2005"), ("2006", "2015"), ("2016", "2025"), ("2026", "2026")]
    assert all(c[0] == config.BLS_URL for c in fake.calls)
    assert all("registrationkey" not in c[1] for c in fake.calls)
    assert fake.calls[0][2] == "bls-TEST1-1996-2005.json"


def test_m13_ignored(series):
    assert "2001-13" not in series
    assert 999.0 not in series.values()
    assert series["2001-12"] == 112.0


def test_annual_average(series):
    # 2000 months are 91..102
    assert bls.annual_average(series, 2000) == pytest.approx(sum(range(91, 103)) / 12)


def test_missing_month_fails(series):
    with pytest.raises(bls.DataError, match="2002"):
        bls.annual_average(series, 2002)


def test_factor_2025_is_one():
    values = {f"{y}-{m:02d}": 100.0 + y - 1996 + m for y in range(1996, 2026) for m in range(1, 13)}
    factors = bls.cpi_factors(values, (1996, 2025), 2025)
    assert factors[2025] == 1.0
    assert factors[1996] > 1.0
    assert sorted(factors) == list(range(1996, 2026))


def test_index_base_is_100():
    out = bls.price_index({"a": {"1998-06": 50.0, "1998-07": 55.0}, "b": {"1998-06": 200.0, "1998-07": 190.0}})
    assert out["months"] == ["1998-06", "1998-07"]
    assert out["series"]["a"] == [100.0, 110.0]
    assert out["series"]["b"] == [100.0, 95.0]


def test_index_ends_at_shared_latest():
    out = bls.price_index({
        "a": {"1998-05": 1.0, "1998-06": 10.0, "1998-07": 11.0, "1998-08": 12.0},
        "b": {"1998-06": 10.0, "1998-07": 11.0},
    })
    assert out["months"] == ["1998-06", "1998-07"]
    assert len(out["series"]["a"]) == len(out["series"]["b"]) == 2


def test_index_missing_base_fails():
    with pytest.raises(bls.DataError):
        bls.price_index({"a": {"1998-07": 1.0}})


def test_failed_reply_fails(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    (tmp_path / "bls-TEST1-2000-2005.json").write_bytes(b"stale")
    with pytest.raises(bls.DataError, match="REQUEST_NOT_PROCESSED"):
        bls.monthly("TEST1", 2000, 2005, fetch=Fake("bls_failed.json"))
    assert not (tmp_path / "bls-TEST1-2000-2005.json").exists()


@pytest.mark.skipif(not os.environ.get("STORMTAX_LIVE"), reason="set STORMTAX_LIVE=1 for a live BLS call")
def test_live_cpi_2025():
    values = bls.monthly(config.SERIES["cpi"], 2024, 2025)
    assert bls.annual_average(values, 2024) > 300


def _year(year, skip=()):
    return {f"{year}-{m:02d}": 100.0 + m for m in range(1, 13) if f"{year}-{m:02d}" not in skip}


def test_uncollected_month_averages_published_months():
    values = _year(2025, skip={"2025-10"})
    assert len(values) == 11
    assert bls.annual_average(values, 2025) == pytest.approx(sum(values.values()) / 11)


def test_other_missing_month_still_fails():
    values = _year(2024, skip={"2024-03"})
    with pytest.raises(bls.DataError, match="2024 has 11 months, need 12"):
        bls.annual_average(values, 2024)


def test_other_missing_month_fails_in_uncollected_year():
    values = _year(2025, skip={"2025-10", "2025-03"})
    with pytest.raises(bls.DataError, match="2025 has 10 months, need 12"):
        bls.annual_average(values, 2025)


def _reply(series_id, rows):
    return {
        "status": "REQUEST_SUCCEEDED",
        "Results": {"series": [{"seriesID": series_id, "data": [
            {"year": y, "period": p, "value": v} for y, p, v in rows
        ]}]},
    }


def test_dash_value_leaves_no_entry():
    reply = _reply("X1", [("2025", "M09", "300.0"), ("2025", "M10", "-"), ("2025", "M11", "302.0")])
    out = bls.monthly("X1", 2025, 2025, fetch=lambda *a, **k: reply)
    assert out == {"2025-09": 300.0, "2025-11": 302.0}


def test_price_index_has_gap_for_missing_month():
    a = {"1998-06": 100.0, "2025-09": 200.0, "2025-11": 220.0}
    b = {"1998-06": 50.0, "2025-09": 60.0, "2025-10": 61.0, "2025-11": 62.0}
    out = bls.price_index({"a": a, "b": b})
    assert out["months"] == ["1998-06", "2025-09", "2025-11"]
    assert all(len(v) == 3 for v in out["series"].values())
