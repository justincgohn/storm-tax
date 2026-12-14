"""Command line: `python -m stormtax build`."""

from __future__ import annotations

import argparse
import sys

from . import build


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="stormtax")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("build", help="build site/data/meta.json, national.json and counties.json")
    parser.parse_args(argv)
    print(build.run())
    return 0


if __name__ == "__main__":
    sys.exit(main())
