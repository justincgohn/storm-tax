from pathlib import Path

import pytest

from stormtax import config, nri

FIXTURE = Path(__file__).parent / "fixtures" / "nri_small.csv"
REAL = config.CACHE_DIR / "nri" / "NRI_Table_Counties.csv"


def test_rate():
    rows = nri.read(FIXTURE)
    chester = rows["42029"]
    assert chester["loss"] == 124_600_000
    assert chester["rate"] == round(124_600_000 / 163_800_000_000 * 1e6, 2)
    assert len(chester["hz"]) == len(config.HAZARDS)


def test_null_hazard_is_zero():
    assert nri.read(FIXTURE)["48301"]["hz"][0] == 0


def test_missing_field_fails(tmp_path):
    lines = FIXTURE.read_text().splitlines()
    header = lines[0].split(",")
    drop = header.index("IFLD_EALB")
    out = [",".join(v for i, v in enumerate(line.split(",")) if i != drop) for line in lines]
    p = tmp_path / "bad.csv"
    p.write_text("\n".join(out) + "\n")
    with pytest.raises(nri.DataError, match="IFLD_EALB"):
        nri.read(p)


def test_national_is_sum_over_sum():
    rows = nri.read(FIXTURE)
    nat = nri.national(rows)
    loss = sum(r["loss"] for r in rows.values())
    value = sum(r["value"] for r in rows.values())
    assert nat["loss"] == loss and nat["value"] == value
    assert nat["rate"] == round(loss / value * 1e6, 2)
    mean_of_rates = sum(r["rate"] for r in rows.values()) / len(rows)
    assert nat["rate"] != round(mean_of_rates, 2)
    assert nat["hz"][-1] == sum(r["hz"][-1] for r in rows.values())


@pytest.mark.skipif(not REAL.exists(), reason="NRI file not cached")
def test_real_file():
    rows = nri.read(REAL)
    assert len(rows) == 3144
    assert round(rows["42029"]["rate"], 1) == 760.7


def test_drought_column_absent_reads_zero(tmp_path):
    lines = FIXTURE.read_text().splitlines()
    drop = lines[0].split(",").index("DRGT_EALB")
    out = [",".join(v for i, v in enumerate(line.split(",")) if i != drop) for line in lines]
    p = tmp_path / "it's no drought.csv"
    p.write_text("\n".join(out) + "\n")
    rows = nri.read(p)
    i = config.HAZARDS.index("DRGT")
    assert all(r["hz"][i] == 0 for r in rows.values())
    assert len(rows["42029"]["hz"]) == len(config.HAZARDS)
