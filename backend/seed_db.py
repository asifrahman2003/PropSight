from __future__ import annotations

from database import DB_PATH, seed_database
from market_seed import MARKET_SEED


def main() -> None:
    seed_database(MARKET_SEED)
    print(f"Seeded {len(MARKET_SEED)} markets into {DB_PATH}")


if __name__ == "__main__":
    main()
