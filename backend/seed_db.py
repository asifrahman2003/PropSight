# File: backend/seed_db.py
# Author: Asifur Rahman
# Purpose: Command-line tool to create the schema and seed the starting markets.

from __future__ import annotations

import argparse

from database import describe_database, seed_database
from market_seed import MARKET_SEED


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Insert the curated seed markets into the PropSight database.",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help=(
            "Delete ALL markets first. This also deletes every user's saved "
            "markets and all metric provenance."
        ),
    )
    args = parser.parse_args()

    inserted = seed_database(MARKET_SEED, reset=args.reset)
    action = "Reset database and seeded" if args.reset else "Added"
    print(f"{action} {inserted} of {len(MARKET_SEED)} seed markets in {describe_database()}")


if __name__ == "__main__":
    main()
