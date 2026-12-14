"""County set and names."""

import json
from functools import lru_cache
from pathlib import Path

from . import config

NAMES_PATH = Path(__file__).resolve().parent / "county_names.json"


class UnknownCounty(ValueError):
    """A county code that is not in the set, the recode list, the Connecticut or Alaska lists."""


@lru_cache(maxsize=None)
def _county_set(path: str) -> frozenset:
    topo = json.loads(Path(path).read_text(encoding="utf-8"))
    geoms = topo["objects"]["counties"]["geometries"]
    return frozenset(str(g["id"]).zfill(5) for g in geoms)


def county_set(topo_path=config.SITE_DATA / "counties.topo.json") -> frozenset:
    return _county_set(str(topo_path))


@lru_cache(maxsize=1)
def _names() -> dict:
    raw = json.loads(NAMES_PATH.read_text(encoding="utf-8"))
    return {fips: (v[0], v[1]) for fips, v in raw.items()}


def names() -> dict:
    return dict(_names())
