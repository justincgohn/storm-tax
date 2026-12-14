"""Join modeled loss, paid claims and prices into the three site data files."""

from __future__ import annotations

import csv
import datetime
import json
import os
import zipfile
from pathlib import Path

from . import bls, claims, config, geography, http, nri
from .measure import class_of, deciles, round0

NRI_FILE = config.CACHE_DIR / "nri" / "NRI_Table_Counties.csv"
HAZARD_FILE = config.CACHE_DIR / "nri" / "NRI_HazardInfo.csv"
CLAIMS_FILE = config.CACHE_DIR / "NfipClaimsV3.parquet"

CLAIMS_AS_OF = "2026-11-15"


class BuildError(Exception):
    """The inputs fail a build check."""


def hazard_labels(path: str | Path = HAZARD_FILE) -> list[dict]:
    """[{code, label}] in config.HAZARDS order, from the NRI hazard table.

    Column 2 is the label and column 3 the prefix. A hazard missing from the
    file fails the build.
    """
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f))[1:]
    label = {r[2]: r[1] for r in rows if len(r) > 2}
    missing = [h for h in config.HAZARDS if h not in label]
    if missing:
        raise BuildError(f"Hazard table has no label for {', '.join(missing)}")
    return [{"code": h, "label": label[h]} for h in config.HAZARDS]


def assemble(
    nri_rows: dict[str, dict],
    claims_out: tuple[dict, dict, dict],
    prices: dict,
    cpi: dict[int, float],
    *,
    hazards: list[dict],
    names: dict[str, tuple[str, str]],
    generated: str,
    retrieved: str | None = None,
) -> tuple[dict, dict, dict]:
    """Return (meta, national, counties) ready to write as JSON.

    nri_rows is nri.read output, claims_out is claims.read output, prices is
    bls.price_index output and cpi maps each window year to its CPI factor.
    """
    claim_blocks, claims_nat, summary = claims_out

    if set(nri_rows) != set(claim_blocks):
        extra = sorted(set(nri_rows) ^ set(claim_blocks))[:5]
        raise BuildError(f"NRI and claims county sets differ, for example {extra}")
    if len(hazards) != len(config.HAZARDS):
        raise BuildError("Hazard labels do not match config.HAZARDS")
    missing = [y for y in claims.YEARS if y not in cpi]
    if missing:
        raise BuildError(f"No CPI factor for {missing[0]}")

    modeled_nat = nri.national(nri_rows)
    if modeled_nat["loss"] <= 0:
        raise BuildError("National modeled loss is 0")
    for year, paid in zip(claims.YEARS, claims_nat["y"]):
        if paid <= 0:
            raise BuildError(f"National paid claims for {year} is 0")

    # Deciles use the rounded rate the site shows.
    decile = deciles({fips: r["rate"] for fips, r in nri_rows.items()})

    counties: dict[str, dict] = {}
    for fips in sorted(nri_rows):
        r = nri_rows[fips]
        counties[fips] = {
            "m": {
                "loss": r["loss"],
                "value": r["value"],
                "rate": r["rate"],
                "d": decile[fips],
                "k": class_of(r["rate"], config.MODELED_CUTS),
                "hz": r["hz"],
            },
            "c": claim_blocks[fips],
        }

    national = {
        "modeled": modeled_nat,
        "claims": claims_nat,
        "prices": prices,
    }

    not_available = {
        fips: block["na"] for fips, block in sorted(claim_blocks.items()) if "na" in block
    }
    meta = {
        "generated": generated,
        "window": list(config.WINDOW),
        "dollar_year": config.DOLLAR_YEAR,
        "classes": {
            "modeled": list(config.MODELED_CUTS),
            "claims": list(config.CLAIMS_CUTS),
        },
        "too_few": config.TOO_FEW,
        "hazards": hazards,
        "names": {fips: list(names[fips]) for fips in sorted(nri_rows)},
        "not_available": not_available,
        "notes": {
            "connecticut_paid": summary["connecticut"]["paid"],
            "bls_uncollected": sorted(config.BLS_UNCOLLECTED),
        },
        "sources": {
            "nri": {
                "publisher": "FEMA",
                "series": "National Risk Index, county table",
                "version": "1.20",
                "date": "December 2025",
                "url": config.NRI_URL,
            },
            "claims": {
                "publisher": "FEMA",
                "series": "OpenFEMA NFIP Redacted Claims v3",
                "as_of": CLAIMS_AS_OF,
                "url": config.CLAIMS_URL,
            },
            "bls": {
                "publisher": "U.S. Bureau of Labor Statistics",
                "series": list(config.SERIES.values()),
                "url": config.BLS_URL,
                "retrieved": retrieved or generated,
            },
        },
    }
    return meta, national, counties


def _dump(obj) -> str:
    return json.dumps(
        obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    )


def write(meta: dict, national: dict, counties: dict, out_dir: str | Path = config.SITE_DATA) -> dict:
    """Write the three files as compact, sorted JSON. Returns their sizes in bytes.

    A rerun with the same data keeps the dates already on disk, so the files
    stay byte-identical from one day to the next.
    """
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    old = out / "meta.json"
    if old.is_file():
        try:
            prev = json.loads(old.read_text(encoding="utf-8"))
            probe = json.loads(_dump(meta))
            probe["generated"] = prev.get("generated")
            probe["sources"]["bls"]["retrieved"] = prev["sources"]["bls"]["retrieved"]
            if probe == prev:
                meta = prev
        except (ValueError, KeyError):
            pass
    sizes = {}
    for name, obj in (("meta", meta), ("national", national), ("counties", counties)):
        data = _dump(obj).encode("utf-8")
        (out / f"{name}.json").write_bytes(data)
        sizes[name] = len(data)
    return sizes


def _download(url: str, cache_key: str) -> Path:
    try:
        return http.fetch_to_file(url, cache_key)
    except Exception as err:
        raise BuildError(
            f"Could not download {url} ({err}). Save the file by hand into "
            f"{config.CACHE_DIR}; the README has the steps."
        ) from err


def ensure_sources() -> None:
    """Download any missing FEMA file into the cache. Present files are left alone."""
    if not Path(CLAIMS_FILE).is_file():
        _download(config.CLAIMS_URL, "NfipClaimsV3.parquet")
    targets = {Path(NRI_FILE).name: Path(NRI_FILE), Path(HAZARD_FILE).name: Path(HAZARD_FILE)}
    if all(t.is_file() for t in targets.values()):
        return
    zip_path = _download(config.NRI_ZIP_URL, "NRI_Table_Counties.zip")
    try:
        with zipfile.ZipFile(zip_path) as z:
            members = {Path(n).name: n for n in z.namelist()}
            for name, target in targets.items():
                if target.is_file():
                    continue
                if name not in members:
                    raise BuildError(f"{name} is not in {config.NRI_ZIP_URL}")
                target.parent.mkdir(parents=True, exist_ok=True)
                tmp = target.with_name(target.name + ".tmp")
                with z.open(members[name]) as src, open(tmp, "wb") as out:
                    out.write(src.read())
                os.replace(tmp, target)
    except zipfile.BadZipFile as err:
        raise BuildError(
            f"{zip_path} is not a valid zip. Delete it and save {config.NRI_ZIP_URL} "
            f"by hand into {config.CACHE_DIR}."
        ) from err


def collect(today: datetime.date | None = None) -> tuple[dict, dict, dict]:
    """Read the cached sources and build the three data objects."""
    ensure_sources()
    today = today or datetime.date.today()
    year = today.year

    nri_rows = nri.read(NRI_FILE)
    cpi_monthly = bls.monthly(config.SERIES["cpi"], 1996, year)
    cpi = bls.cpi_factors(cpi_monthly, config.WINDOW, config.DOLLAR_YEAR)
    series = {
        "commercial": bls.monthly(config.SERIES["commercial"], 1998, year),
        "homeowners": bls.monthly(config.SERIES["homeowners"], 1998, year),
        "cpi": cpi_monthly,
    }
    prices = bls.price_index(series)
    values = {fips: r["value"] for fips, r in nri_rows.items()}
    claims_out = claims.read(CLAIMS_FILE, geography.county_set(), cpi, values)
    iso = today.isoformat()
    meta, national, counties = assemble(
        nri_rows,
        claims_out,
        prices,
        cpi,
        hazards=hazard_labels(),
        names=geography.names(),
        generated=iso,
        retrieved=iso,
    )
    # Keep the code handling summary for the printed report.
    national["_summary"] = claims_out[2]
    return meta, national, counties


def summary_text(meta: dict, national: dict, counties: dict, sizes: dict) -> str:
    """The build summary of spec 7.3."""
    m = national["modeled"]
    c = national["claims"]
    lines = [
        f"National modeled loss ${m['loss']:,} a year on ${m['value']:,} of buildings, "
        f"rate {m['rate']:,.2f} per $1 million",
        "National paid by year (2025 dollars):",
    ]
    for year, paid in zip(claims.YEARS, c["y"]):
        lines.append(f"  {year}  ${paid:,}")
    mod = [0] * 5
    clm: dict = {k: 0 for k in (0, 1, 2, 3, 4, "few", "none", "na")}
    for rec in counties.values():
        mod[rec["m"]["k"]] += 1
        blk = rec["c"]
        clm["na" if "na" in blk else blk["k"]] += 1
    lines.append(f"Counties per modeled class (under to over): {mod}")
    lines.append(
        f"Counties per claims class: {[clm[k] for k in range(5)]}, too few {clm['few']}, "
        f"no claims {clm['none']}, not available {clm['na']}"
    )
    s = national.get("_summary")
    if s:
        lines.append(f"Claims rows in window: {s['rows']:,}")
        lines.append(
            f"No county: {s['no_county']['rows']:,} rows, {s['no_county']['n']:,} paid, "
            f"${s['no_county']['paid']:,}"
        )
        lines.append(
            f"Territories: {s['territories']['rows']:,} rows, {s['territories']['n']:,} paid, "
            f"${s['territories']['paid']:,}"
        )
        for code, b in s["recodes"].items():
            lines.append(f"Recode {code}: {b['rows']:,} rows, {b['n']:,} paid, ${b['paid']:,}")
        ct = s["connecticut"]
        lines.append(f"Connecticut: {ct['n']:,} paid, ${ct['paid']:,}")
        for code, b in s["unallocable"].items():
            lines.append(f"Unallocable {code}: {b['n']:,} paid claims")
    for fips, label in (("42029", "Chester PA"), ("12086", "Miami-Dade FL"), ("48201", "Harris TX")):
        rec = counties[fips]
        lines.append(
            f"Hand check {label} {fips}: modeled rate {rec['m']['rate']:,.2f}, "
            f"loss ${rec['m']['loss']:,}, claims {rec['c']['n']:,}, claims rate {rec['c']['rate']}"
        )
    lines.append("File sizes: " + ", ".join(f"{k}.json {v:,} bytes" for k, v in sizes.items()))
    return "\n".join(lines)


def run(out_dir: str | Path = config.SITE_DATA) -> str:
    meta, national, counties = collect()
    summary = national.pop("_summary")
    sizes = write(meta, national, counties, out_dir)
    national["_summary"] = summary
    return summary_text(meta, national, counties, sizes)
