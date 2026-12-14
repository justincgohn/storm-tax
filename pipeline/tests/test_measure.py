import json
from pathlib import Path

import pytest

from stormtax import measure

CASES = json.loads((Path(__file__).resolve().parents[2] / "shared" / "measure-cases.json").read_text())


@pytest.mark.parametrize("c", CASES["class_of"], ids=lambda c: c["name"])
def test_class_of(c):
    assert measure.class_of(c["value"], c["cuts"]) == c["expected"]


@pytest.mark.parametrize("c", CASES["claims_class"], ids=lambda c: c["name"])
def test_claims_class(c):
    assert measure.claims_class(c["n"], c["rate"]) == c["expected"]


@pytest.mark.parametrize("c", CASES["largest_year"], ids=lambda c: c["name"])
def test_largest_year(c):
    year, share = measure.largest_year(c["years"], c["values"])
    assert year == c["expected"]["year"]
    assert share == c["expected"]["share"]


@pytest.mark.parametrize("c", CASES["decile"], ids=lambda c: c["name"])
def test_decile_cases(c):
    rates = {str(i): r for i, r in enumerate(c["rates"])}
    got = measure.deciles(rates)
    assert [got[str(i)] for i in range(len(c["rates"]))] == c["expected"]


def test_decile_bounds():
    rates = {f"{i:05d}": float(i) * 1.5 for i in range(3144)}
    got = measure.deciles(rates)
    assert got["03143"] == 9
    assert got["00000"] == 0
    assert set(got.values()) == set(range(10))


def test_decile_ties_share_a_decile():
    got = measure.deciles({"a": 1.0, "b": 1.0, "c": 1.0, "d": 5.0})
    assert got["a"] == got["b"] == got["c"] == 0
    assert got["d"] == 9


@pytest.mark.parametrize("c", CASES["round"], ids=lambda c: c["name"])
def test_round(c):
    assert getattr(measure, c["fn"])(c["value"]) == c["expected"]


def test_claims_class_needs_rate():
    with pytest.raises(ValueError):
        measure.claims_class(50, None)
