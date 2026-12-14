"""Read the FEMA National Risk Index county table: modeled building loss."""

from __future__ import annotations

from pathlib import Path

import duckdb

from . import config
from .measure import round0, round2

REQUIRED = ("STCOFIPS", "EAL_VALB", "BUILDVALUE") + tuple(f"{h}_EALB" for h in config.HAZARDS)
# Drought is modeled for agriculture only, so the real file has no DRGT_EALB.
# It is read as 0 when the column is absent.
OPTIONAL = frozenset({"DRGT_EALB"})
_VARCHAR = ("STATEFIPS", "STCOFIPS", "COUNTYFIPS")


class DataError(Exception):
    """The NRI file is missing a required field or has an unusable value."""


def read(path: str | Path) -> dict[str, dict]:
    """Per county (states and DC): loss, value, rate, hz.

    loss and hz are whole dollars, rate is dollars a year per $1 million of
    building value to 2 decimals. A null hazard loss is 0. hz follows config.HAZARDS.
    """
    path = str(path).replace("'", "''")
    con = duckdb.connect()
    try:
        types = "{" + ", ".join(f"'{c}': 'VARCHAR'" for c in _VARCHAR) + "}"
        source = f"read_csv('{path}', types={types})"
        columns = {row[0] for row in con.execute(f"DESCRIBE SELECT * FROM {source}").fetchall()}
        for field in ("STATEFIPS",) + REQUIRED:
            if field not in columns and field not in OPTIONAL:
                raise DataError(f"NRI file is missing required field {field}")
        hz_cols = [f"{h}_EALB" if f"{h}_EALB" in columns else "0" for h in config.HAZARDS]
        cols = ", ".join(["STCOFIPS", "EAL_VALB", "BUILDVALUE"] + hz_cols)
        rows = con.execute(
            f"SELECT {cols} FROM {source} WHERE STATEFIPS <= '56' ORDER BY STCOFIPS"
        ).fetchall()
    finally:
        con.close()
    out: dict[str, dict] = {}
    for code, loss, value, *hz in rows:
        if loss is None or value is None or value <= 0:
            raise DataError(f"County {code} has no usable EAL_VALB or BUILDVALUE")
        out[code] = {
            "loss": round0(loss),
            "value": round0(value),
            "rate": round2(loss / value * 1_000_000),
            "hz": [round0(h or 0) for h in hz],
        }
    return out


def national(rows: dict[str, dict]) -> dict:
    """National modeled figures: sum over sum of the counties."""
    loss = sum(r["loss"] for r in rows.values())
    value = sum(r["value"] for r in rows.values())
    hz = [sum(r["hz"][i] for r in rows.values()) for i in range(len(config.HAZARDS))]
    return {"loss": loss, "value": value, "rate": round2(loss / value * 1_000_000), "hz": hz}
