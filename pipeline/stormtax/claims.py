"""Read NFIP paid claims: yearly paid per county in constant dollars.

One DuckDB query groups the parquet by county code, loss year and a
non-residential flag. County code rules are applied in Python on those groups.
"""

from __future__ import annotations

from pathlib import Path

import duckdb

from . import config
from .geography import UnknownCounty
from .measure import claims_class, largest_year, round0, round1, round2

YEARS = list(range(config.WINDOW[0], config.WINDOW[1] + 1))

# Paid is the sum of the three paid fields, nulls 0. A paid claim has Paid > 0.
_PAID = (
    "coalesce(amountPaidOnBuildingClaim, 0)"
    " + coalesce(amountPaidOnContentsClaim, 0)"
    " + coalesce(amountPaidOnIncreasedCostOfComplianceClaim, 0)"
)


def _query(path: str) -> list[tuple]:
    path = path.replace("'", "''")
    nonres = ", ".join(str(c) for c in sorted(config.NONRES))
    sql = f"""
        SELECT countyCode, yearOfLoss, nonres,
               count(*) AS n_rows,
               count(*) FILTER (WHERE paid > 0) AS n_paid,
               coalesce(sum(paid) FILTER (WHERE paid > 0), 0)::DOUBLE AS paid_sum
        FROM (
            SELECT countyCode, yearOfLoss,
                   coalesce(occupancyType IN ({nonres}), false) AS nonres,
                   ({_PAID}) AS paid
            FROM read_parquet('{path}')
            WHERE yearOfLoss BETWEEN {config.WINDOW[0]} AND {config.WINDOW[1]}
        )
        GROUP BY countyCode, yearOfLoss, nonres
    """
    con = duckdb.connect()
    try:
        return con.execute(sql).fetchall()
    finally:
        con.close()


class _Bucket:
    """Yearly sums in constant dollars for one county or one summary line."""

    def __init__(self) -> None:
        self.real = dict.fromkeys(YEARS, 0.0)
        self.n = 0
        self.rows = 0
        self.nominal = 0.0
        self.nonres = 0.0

    def add(self, year: int, nonres: bool, rows: int, n: int, paid: float, factor: float) -> None:
        real = paid * factor
        self.real[year] += real
        self.rows += rows
        self.n += n
        self.nominal += paid
        if nonres:
            self.nonres += real

    @property
    def total(self) -> float:
        return sum(self.real.values())

    def line(self) -> dict:
        return {
            "rows": self.rows,
            "n": self.n,
            "paid": round0(self.total),
            "nominal": round0(self.nominal),
        }


def _block(b: _Bucket, value: float | None) -> dict:
    """The claims block for one place from its bucket and building value."""
    total = b.total
    avg = total / len(YEARS)
    y = [round0(b.real[year]) for year in YEARS]
    rate = None
    # A building value of 0 is as unusable as a missing one: no rate.
    if value and b.n > 0:
        rate = round2(avg / value * 1_000_000)
    ly, ls = largest_year(YEARS, y)
    return {
        "y": y,
        "n": b.n,
        "avg": round0(avg),
        "rate": rate,
        "ly": ly,
        "ls": ls,
        "nr": round1(b.nonres / total * 100) if b.n > 0 and total > 0 else None,
    }


def read(
    path: str | Path,
    county_set,
    cpi_factor: dict[int, float],
    values: dict[str, float],
) -> tuple[dict[str, dict], dict, dict]:
    """Claims per county, the national figure and a summary of code handling.

    counties: every county in county_set maps to a claims block, or {"na": reason}.
    national: every row in the window, null and territory codes included. It is
    built from the raw rows, never from the county blocks.
    summary: rows, paid claims (n) and dollars for no_county, territories, each
    recode, connecticut and each unallocable code. paid is in 2025 dollars.
    """
    groups = _query(str(path))
    counties = {fips: _Bucket() for fips in county_set}
    nat = _Bucket()
    no_county = _Bucket()
    territories = _Bucket()
    recodes = {code: _Bucket() for code in config.RECODES}
    connecticut = _Bucket()
    unalloc = {code: _Bucket() for code in config.UNALLOCABLE}

    for code, year, nonres, n_rows, n_paid, paid in groups:
        factor = cpi_factor[year]
        args = (year, bool(nonres), n_rows, n_paid, paid, factor)
        nat.add(*args)
        if code is None:
            no_county.add(*args)
            continue
        if code in recodes:
            recodes[code].add(*args)
            code = config.RECODES[code]
        if code in counties:
            counties[code].add(*args)
        elif code in config.CT_OLD:
            connecticut.add(*args)
        elif code in unalloc:
            unalloc[code].add(*args)
        elif code[:2] in config.TERRITORIES:
            territories.add(*args)
        else:
            raise UnknownCounty(f"Claims county code {code!r} is not in the county set")

    na: dict[str, str] = {fips: "connecticut" for fips in config.CT_REGIONS}
    for old, successors in config.UNALLOCABLE.items():
        if unalloc[old].n > 0:
            for fips in successors:
                na[fips] = "alaska_split"

    out: dict[str, dict] = {}
    for fips in sorted(counties):
        if fips in na:
            out[fips] = {"na": na[fips]}
            continue
        block = _block(counties[fips], values[fips] if fips in values else None)
        if block["n"] >= config.TOO_FEW and block["rate"] is None:
            raise ValueError(f"County {fips} has {block['n']} paid claims but no building value")
        block["k"] = claims_class(block["n"], block["rate"])
        out[fips] = block

    national = _block(nat, None)
    del national["rate"]
    national["no_county"] = {"n": no_county.n, "paid": round0(no_county.total)}
    national["territories"] = {"n": territories.n, "paid": round0(territories.total)}

    summary = {
        "rows": nat.rows,
        "no_county": no_county.line(),
        "territories": territories.line(),
        "recodes": {code: b.line() for code, b in recodes.items()},
        "connecticut": connecticut.line(),
        "unallocable": {code: b.line() for code, b in unalloc.items()},
    }
    return out, national, summary
