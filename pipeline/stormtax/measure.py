"""Shared measure rules: classes, deciles and the largest year.

The same rules are ported to site/js/measure.js. Both pass shared/measure-cases.json.
"""

from __future__ import annotations

import math

from . import config


def round0(x: float) -> int:
    """Whole number, halves go up (same as JavaScript Math.round for x >= 0)."""
    return math.floor(x + 0.5)


def round1(x: float) -> float:
    """One decimal, halves go up. Python round() goes half to even, so never use it here."""
    return math.floor(x * 10 + 0.5) / 10


def round2(x: float) -> float:
    """Two decimals, halves go up."""
    return math.floor(x * 100 + 0.5) / 100


def class_of(value: float, cuts: tuple[int, ...] | list[int]) -> int:
    """0 to len(cuts) from the cuts. A value equal to a cut goes to the higher class."""
    k = 0
    for cut in cuts:
        if value >= cut:
            k += 1
    return k


def deciles(rates: dict[str, float]) -> dict[str, int]:
    """Decile 0..9 per key. share = counties with a smaller rate / (N - 1)."""
    n = len(rates)
    if n <= 1:
        return {key: 0 for key in rates}
    ordered = sorted(rates.values())
    out: dict[str, int] = {}
    for key, rate in rates.items():
        # Number of values strictly smaller, by binary search.
        lo, hi = 0, n
        while lo < hi:
            mid = (lo + hi) // 2
            if ordered[mid] < rate:
                lo = mid + 1
            else:
                hi = mid
        # share = lo / (n - 1); decile = floor(share * 10), in exact integer math.
        out[key] = min(9, lo * 10 // (n - 1))
    return out


def claims_class(n: int, rate: float | None) -> int | str:
    """Claims class: "none" with no paid claims, "few" under TOO_FEW, else 0..4."""
    if n == 0:
        return "none"
    if n < config.TOO_FEW:
        return "few"
    if rate is None:
        raise ValueError("claims_class needs a rate when n is 50 or more")
    return class_of(rate, config.CLAIMS_CUTS)


def largest_year(years: list[int], values: list[float]) -> tuple[int | None, float | None]:
    """Earliest year with the largest value, and its share of the sum in percent
    (1 decimal). (None, None) when every value is 0."""
    top = max(values, default=0)
    if top <= 0:
        return None, None
    total = sum(values)
    year = years[values.index(top)]
    return year, round1(top / total * 100)
