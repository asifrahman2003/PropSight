from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from database import (
    initialize_database,
    summarize_source_observations,
    upsert_source_observations,
)
from ingestion.census import fetch_acs_place_profile
from ingestion.hud import fetch_fair_market_rent_by_zip
from ingestion.zillow import parse_zillow_csv


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Ingest public market data into PropSight SQLite staging tables."
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    zillow_parser = subparsers.add_parser(
        "zillow",
        help="Load a local Zillow Research wide CSV into source_observations.",
    )
    zillow_parser.add_argument("--csv", required=True, type=Path)
    zillow_parser.add_argument(
        "--metric",
        required=True,
        choices=["zhvi", "zori", "home_value", "rent"],
    )
    zillow_parser.add_argument("--region-type", default="market")
    zillow_parser.add_argument("--limit-rows", type=int)

    census_parser = subparsers.add_parser(
        "census-place",
        help="Preview Census ACS profile values for one place FIPS.",
    )
    census_parser.add_argument("--state-fips", required=True)
    census_parser.add_argument("--place-fips", required=True)
    census_parser.add_argument("--year", type=int, default=2022)
    census_parser.add_argument("--api-key", default=os.environ.get("CENSUS_API_KEY"))

    hud_parser = subparsers.add_parser(
        "hud-fmr",
        help="Preview HUD Fair Market Rent response for one ZIP code.",
    )
    hud_parser.add_argument("--zip", required=True)
    hud_parser.add_argument("--year", required=True, type=int)
    hud_parser.add_argument("--token", default=os.environ.get("HUD_API_TOKEN"))

    subparsers.add_parser(
        "summary",
        help="Print current source_observations staging summary.",
    )

    args = parser.parse_args()
    initialize_database()

    if args.command == "zillow":
        observations, result = parse_zillow_csv(
            args.csv,
            metric=args.metric,
            region_type=args.region_type,
            limit_rows=args.limit_rows,
        )
        inserted = upsert_source_observations(observations)
        print(json.dumps({**result.__dict__, "upserted": inserted}, indent=2))
        return

    if args.command == "census-place":
        payload = fetch_acs_place_profile(
            state_fips=args.state_fips,
            place_fips=args.place_fips,
            year=args.year,
            api_key=args.api_key,
        )
        print(json.dumps(payload, indent=2))
        return

    if args.command == "hud-fmr":
        if not args.token:
            raise SystemExit("HUD token required. Set HUD_API_TOKEN or pass --token.")

        payload = fetch_fair_market_rent_by_zip(
            zip_code=args.zip,
            year=args.year,
            access_token=args.token,
        )
        print(json.dumps(payload, indent=2))
        return

    if args.command == "summary":
        print(json.dumps(summarize_source_observations(), indent=2))


if __name__ == "__main__":
    main()
