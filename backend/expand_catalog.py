# File: backend/expand_catalog.py
# Author: Asifur Rahman
# Purpose: Adds every qualifying U.S. city above a population cutoff to the market catalog.

"""Add every U.S. city above a population cutoff to the PropSight catalog.

    npm run catalog:expand                              cities with 100,000+ people
    npm run catalog:expand -- --min-population 50000    a lower cutoff
    npm run catalog:expand -- --dry-run                 list what would be added

A city qualifies when Zillow has current home values and rents for it and the
Census has its coordinates and population. Existing markets are left as they
are. After adding cities, the regular refresh runs on the same downloads, so
every market gets Census population, rental vacancy, and rent burden, with the
usual quality checks.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import zipfile
from pathlib import Path

from database import fetch_all_markets, initialize_database, insert_catalog_markets
from ingestion.catalog import build_catalog_markets
from ingestion.population import POPULATION_ESTIMATES_URL
from refresh_data import ZILLOW_EXPORTS, download_file, run_refresh

GAZETTEER_URL = (
    "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/"
    "2025_Gazetteer/2025_Gaz_place_national.zip"
)


def download_sources(directory: Path) -> Path:
    """Download every source into ``directory``; return the gazetteer path."""
    for metric, url in ZILLOW_EXPORTS.items():
        print(f"Downloading {metric}.csv...", file=sys.stderr)
        download_file(url, directory / f"{metric}.csv")

    print("Downloading population.csv...", file=sys.stderr)
    download_file(POPULATION_ESTIMATES_URL, directory / "population.csv")

    print("Downloading Census gazetteer...", file=sys.stderr)
    archive = directory / "gazetteer.zip"
    download_file(GAZETTEER_URL, archive)

    with zipfile.ZipFile(archive) as zipped:
        name = next(item for item in zipped.namelist() if item.endswith(".txt"))
        gazetteer = directory / "gazetteer.txt"
        gazetteer.write_bytes(zipped.read(name))

    return gazetteer


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Add U.S. cities above a population cutoff to the catalog.",
    )
    parser.add_argument(
        "--min-population",
        type=int,
        default=100_000,
        help="Smallest city population to include (default: 100000).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="List the cities that would be added without changing anything.",
    )
    args = parser.parse_args()
    initialize_database()
    existing_ids = {market["id"] for market in fetch_all_markets()}

    with tempfile.TemporaryDirectory(prefix="propsight-catalog-") as temp_name:
        directory = Path(temp_name)
        gazetteer = download_sources(directory)
        candidates = build_catalog_markets(
            directory / "zhvi.csv",
            directory / "zori.csv",
            gazetteer,
            directory / "population.csv",
            limit=None,
            min_population=args.min_population,
        )
        new_markets = [m for m in candidates if m["id"] not in existing_ids]
        report = {
            "minPopulation": args.min_population,
            "qualifyingCities": len(candidates),
            "alreadyInCatalog": len(candidates) - len(new_markets),
            "toAdd": len(new_markets),
            "examples": [f"{m['city']}, {m['state']}" for m in new_markets[:15]],
        }

        if args.dry_run:
            print(json.dumps(report, indent=2))
            return

        report["added"] = len(insert_catalog_markets(new_markets))
        print(f"Added {report['added']} cities; refreshing all markets...", file=sys.stderr)
        summary = run_refresh(
            csv_dir=directory,
            census_api_key=os.environ.get("CENSUS_API_KEY") or None,
        )

    print(json.dumps({"catalog": report, "refresh": summary}, indent=2))

    if summary["status"] == "failed":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
