"""BLS price series: monthly values, CPI annual averages and the price index.

Uses the public API v1, which needs no key. Each request covers at most ten
years. Every reply is cached under CACHE_DIR by `http.post_json`.
"""

from __future__ import annotations

import datetime

from stormtax import config, http
from stormtax.measure import round1

SPAN = 10  # BLS v1 allows at most ten years a request


class DataError(Exception):
    """A BLS reply or series is not usable."""


def _spans(first_year: int, last_year: int) -> list[tuple[int, int]]:
    return [(y, min(y + SPAN - 1, last_year)) for y in range(first_year, last_year + 1, SPAN)]


def _parse(reply: dict, series_id: str) -> dict[str, float]:
    status = reply.get("status")
    if status != "REQUEST_SUCCEEDED":
        raise DataError(f"BLS reply for {series_id}: {status} {reply.get('message')}")
    found = {s.get("seriesID"): s for s in reply.get("Results", {}).get("series", [])}
    if series_id not in found:
        raise DataError(f"BLS reply has no series {series_id}")
    out: dict[str, float] = {}
    for row in found[series_id].get("data", []):
        period = row["period"]
        if not (period.startswith("M") and period != "M13"):
            continue  # M13 is the annual average; we compute our own
        try:
            value = float(row["value"])
        except ValueError:
            continue  # BLS writes "-" for a month with no value: leave a gap, never 0 or NaN
        out[f"{row['year']}-{period[1:]}"] = value
    return out


def monthly(
    series_id: str,
    first_year: int,
    last_year: int,
    fetch=http.post_json,
) -> dict[str, float]:
    """Monthly values keyed "YYYY-MM", fetched in spans of at most ten years."""
    this_year = datetime.date.today().year
    out: dict[str, float] = {}
    for y1, y2 in _spans(first_year, last_year):
        name = f"bls-{series_id}-{y1}-{y2}.json"
        body = {"seriesid": [series_id], "startyear": str(y1), "endyear": str(y2)}
        # A span that reaches this year gains months, so its cache expires.
        max_age = 7 if y2 >= this_year else None
        reply = fetch(config.BLS_URL, body, name, max_age_days=max_age)
        try:
            out.update(_parse(reply, series_id))
        except DataError:
            (config.CACHE_DIR / name).unlink(missing_ok=True)  # never keep a failed reply
            raise
    return out


def annual_average(monthly_values: dict[str, float], year: int) -> float:
    """Mean of the 12 monthly values of `year`.

    A month BLS did not collect (config.BLS_UNCOLLECTED) may be missing; the
    mean is then over the published months, as BLS computes it.
    """
    keys = [f"{year}-{m:02d}" for m in range(1, 13)]
    values = [monthly_values[k] for k in keys if k in monthly_values]
    missing = [k for k in keys if k not in monthly_values]
    if any(k not in config.BLS_UNCOLLECTED for k in missing):
        raise DataError(f"{year} has {len(values)} months, need 12")
    return sum(values) / len(values)


def cpi_factors(
    monthly_values: dict[str, float], window: tuple[int, int], dollar_year: int
) -> dict[int, float]:
    """Factor that turns dollars of each window year into dollars of `dollar_year`."""
    base = annual_average(monthly_values, dollar_year)
    return {y: base / annual_average(monthly_values, y) for y in range(window[0], window[1] + 1)}


def price_index(series: dict[str, dict[str, float]], base: str = "1998-06") -> dict:
    """Index each series to its `base` month = 100, to the latest month all share."""
    for key, values in series.items():
        if base not in values:
            raise DataError(f"series {key} has no {base} value")
    shared = set.intersection(*(set(v) for v in series.values()))
    months = sorted(m for m in shared if m >= base)
    return {
        "months": months,
        "series": {
            key: [round1(values[m] / values[base] * 100) for m in months]
            for key, values in series.items()
        },
    }
