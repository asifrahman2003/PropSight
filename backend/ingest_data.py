# File: backend/ingest_data.py
# Author: Asifur Rahman
# Purpose: Command-line tool to stage individual sources (Zillow, Census, HUD) and promote them into markets.

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from database import (
    delete_source_observations,
    get_data_source_status,
    initialize_database,
    insert_catalog_markets,
    promote_source_observations,
    upsert_source_observations,
)
from ingestion.census import (
    LATEST_ACS5_YEAR,
    build_acs_place_observations,
    fetch_acs_place_profile,
)
from ingestion.catalog import build_catalog_markets
from ingestion.hud import build_hud_fmr_observations, fetch_fair_market_rent_by_zip
from ingestion.zillow import parse_zillow_csv


# Ingestion is two-step on purpose: each source is first "staged" as raw rows
# in source_observations, then "promote" copies matching values onto the
# markets table the site reads. Staging one source never touches live data.
def main() -> None:
    """Parse the subcommand and run one ingestion step, printing a JSON report."""
    parser = argparse.ArgumentParser(
        description="Ingest public market data into PropSight SQLite staging tables."
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    zillow_parser = subparsers.add_parser(
        "zillow",
        help="Load a local Zillow Research wide CSV into source_observations.",
    )
    zillow_parser.add_argument("--csv", required=True, type=Path)
    # zhvi and home_value are aliases (Zillow Home Value Index), as are zori
    # and rent (Zillow Observed Rent Index).
    zillow_parser.add_argument(
        "--metric",
        required=True,
        choices=["zhvi", "zori", "home_value", "rent"],
    )
    zillow_parser.add_argument("--region-type", default="market")
    zillow_parser.add_argument("--limit-rows", type=int)
    zillow_parser.add_argument(
        "--regions",
        help="Comma-separated names or City:ST pairs, such as Phoenix:AZ,Tucson:AZ.",
    )
    zillow_parser.add_argument(
        "--replace",
        action="store_true",
        help="Clear existing Zillow observations for this metric before loading.",
    )

    census_parser = subparsers.add_parser(
        "census-place",
        help="Fetch and stage Census ACS profile values for one place FIPS.",
    )
    census_parser.add_argument("--state-fips", required=True)
    census_parser.add_argument("--place-fips", required=True)
    census_parser.add_argument("--year", type=int, default=LATEST_ACS5_YEAR)
    # Secrets default to environment variables so they stay out of shell history.
    census_parser.add_argument("--api-key", default=os.environ.get("CENSUS_API_KEY"))

    hud_parser = subparsers.add_parser(
        "hud-fmr",
        help="Fetch and stage HUD Fair Market Rent values for one ZIP code.",
    )
    hud_parser.add_argument("--zip", required=True)
    hud_parser.add_argument("--year", required=True, type=int)
    hud_parser.add_argument("--token", default=os.environ.get("HUD_API_TOKEN"))

    subparsers.add_parser(
        "summary",
        help="Print current source_observations staging summary.",
    )
    subparsers.add_parser(
        "promote",
        help="Promote staged Zillow observations into matching catalog markets.",
    )
    catalog_parser = subparsers.add_parser(
        "catalog",
        help="Add geocoded catalog markets from Zillow and Census downloads.",
    )
    catalog_parser.add_argument("--zhvi", required=True, type=Path)
    catalog_parser.add_argument("--zori", required=True, type=Path)
    catalog_parser.add_argument("--gazetteer", required=True, type=Path)
    catalog_parser.add_argument("--population", required=True, type=Path)
    catalog_parser.add_argument("--limit", type=int, default=25)

    args = parser.parse_args()
    # Creates the tables on a fresh database; safe to run every time.
    initialize_database()

    if args.command == "zillow":
        # --replace clears this metric first, so regions dropped from a newer
        # CSV don't linger as stale rows.
        deleted = (
            delete_source_observations("zillow", args.metric)
            if args.replace
            else 0
        )
        observations, result = parse_zillow_csv(
            args.csv,
            metric=args.metric,
            region_type=args.region_type,
            limit_rows=args.limit_rows,
            # Lower-cased set of region filters; None loads every row.
            region_names=(
                {
                    region.strip().lower()
                    for region in args.regions.split(",")
                    if region.strip()
                }
                if args.regions
                else None
            ),
        )
        inserted = upsert_source_observations(observations)
        print(
            json.dumps(
                {**result.__dict__, "deleted": deleted, "upserted": inserted},
                indent=2,
            )
        )
        return

    if args.command == "census-place":
        try:
            payload = fetch_acs_place_profile(
                state_fips=args.state_fips,
                place_fips=args.place_fips,
                year=args.year,
                api_key=args.api_key,
            )
        except Exception as error:
            # Network and API errors exit with a readable message, not a traceback.
            raise SystemExit(f"Census ingestion failed: {error}") from error
        observations = build_acs_place_observations(payload)
        inserted = upsert_source_observations(observations)
        print(
            json.dumps(
                {"source": "census_acs", "profile": payload, "upserted": inserted},
                indent=2,
            )
        )
        return

    # HUD FMR is optional: staged for reference but not shown on the site.
    if args.command == "hud-fmr":
        if not args.token:
            raise SystemExit("HUD token required. Set HUD_API_TOKEN or pass --token.")

        try:
            payload = fetch_fair_market_rent_by_zip(
                zip_code=args.zip,
                year=args.year,
                access_token=args.token,
            )
        except Exception as error:
            raise SystemExit(f"HUD ingestion failed: {error}") from error
        observations = build_hud_fmr_observations(payload, args.zip, args.year)
        inserted = upsert_source_observations(observations)
        print(
            json.dumps(
                {"source": "hud_fmr", "zip": args.zip, "upserted": inserted},
                indent=2,
            )
        )
        return

    if args.command == "summary":
        print(json.dumps(get_data_source_status(), indent=2))
        return

    # Promotion runs every staged source in a fixed order (Zillow, Census ACS,
    # population, HUD) and reports which markets changed.
    if args.command == "promote":
        print(json.dumps(promote_source_observations(), indent=2))
        return

    # Adds new cities to the catalogue. --limit is clamped to 1-100 per run.
    # Cities already in the catalogue only get their population refreshed.
    if args.command == "catalog":
        markets = build_catalog_markets(
            args.zhvi,
            args.zori,
            args.gazetteer,
            args.population,
            limit=max(1, min(args.limit, 100)),
        )
        inserted = insert_catalog_markets(markets)
        print(
            json.dumps(
                {
                    "candidates": len(markets),
                    "inserted": len(inserted),
                    "marketIds": inserted,
                },
                indent=2,
            )
        )


if __name__ == "__main__":
    main()
