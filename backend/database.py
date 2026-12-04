# File: backend/database.py
# Author: Asifur Rahman
# Purpose: Database layer: schema, migrations, market queries and serialization, accounts, saved markets, pipeline runs and data promotion.

from __future__ import annotations

import hashlib
import json
import re
import os
import secrets
from contextlib import contextmanager, nullcontext
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator
from uuid import uuid4

from db_backend import INTEGRITY_ERRORS, Connection, Row, connect
from ingestion.models import SourceObservation
from ingestion.names import metro_short_name, place_match_key


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "propsight.db"
DB_PATH = Path(os.environ.get("PROPSIGHT_DB_PATH", DEFAULT_DB_PATH))
# Postgres in production; SQLite at DB_PATH when unset.
DATABASE_URL = os.environ.get("DATABASE_URL") or None
# Postgres schema to use instead of the default (tests use a throwaway one).
DB_SCHEMA: str | None = None

MARKET_LAYER_KEYS = [
    "rentToPriceRatio",
    "rentGrowthYoY",
    "vacancyRate",
    "rentBurden",
]

MARKET_METRIC_KEYS = {
    "typicalHomeValue": "typical_home_value",
    "typicalRent": "typical_rent",
    "homeGrowthYoY": "home_growth_yoy",
    "rentGrowthYoY": "rent_growth_yoy",
    "vacancyRate": "vacancy_rate",
    "rentBurden": "rent_burden",
    "rentToPriceRatio": "rent_to_price_ratio",
    "population": "population",
    "daysToPending": "days_to_pending",
    "priceCutShare": "price_cut_share",
    "saleToListRatio": "sale_to_list_ratio",
    "propertyTaxRate": "property_tax_rate",
}

# Census reports real estate taxes of $10,000 or more as 10,001.
CENSUS_TAX_TOP_CODE = 10_001

# Zillow metro metrics: staged metric name -> (markets column, provenance key,
# multiplier to store, methodology). Shares and ratios are stored as percents.
METRO_MARKET_SPEED = {
    "days_to_pending": (
        "days_to_pending",
        "daysToPending",
        1.0,
        "Median days from listing to pending sale for homes in the {metro} metro "
        "(Zillow, smoothed).",
    ),
    "price_cut_share": (
        "price_cut_share",
        "priceCutShare",
        100.0,
        "Share of for-sale listings with a price cut during the month in the "
        "{metro} metro (Zillow, smoothed).",
    ),
    "sale_to_list": (
        "sale_to_list_ratio",
        "saleToListRatio",
        100.0,
        "Median sale price as a percentage of final list price in the {metro} "
        "metro (Zillow, smoothed). Above 100% means homes sell over asking.",
    ),
}

LEGACY_METHODOLOGY = {
    "typicalHomeValue": "Initial curated market baseline; replace with the next Zillow Research refresh.",
    "typicalRent": "Initial curated market baseline; replace with the next Zillow Research or HUD refresh.",
    "homeGrowthYoY": "Year-over-year change from the initial curated market baseline.",
    "rentGrowthYoY": "Year-over-year change from the initial curated market baseline.",
    "vacancyRate": "Initial curated vacancy baseline; replace with Census ACS housing-unit data.",
    "rentBurden": "Initial curated rent burden baseline; replace with Census ACS data.",
    "rentToPriceRatio": "Annualized typical rent divided by typical home value.",
    "population": "Initial curated city population baseline; replace with a Census population estimate.",
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id
ON auth_sessions(user_id);

CREATE TABLE IF NOT EXISTS markets (
    id TEXT PRIMARY KEY,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    metro TEXT NOT NULL,
    county TEXT NOT NULL,
    population INTEGER NOT NULL,
    overview TEXT NOT NULL,
    typical_home_value INTEGER NOT NULL,
    typical_rent INTEGER NOT NULL,
    home_growth_yoy REAL NOT NULL,
    rent_growth_yoy REAL NOT NULL,
    vacancy_rate REAL NOT NULL,
    rent_burden REAL NOT NULL,
    rent_to_price_ratio REAL NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    bound_north REAL NOT NULL,
    bound_south REAL NOT NULL,
    bound_east REAL NOT NULL,
    bound_west REAL NOT NULL,
    region_type TEXT NOT NULL DEFAULT 'city',
    has_vacancy_data INTEGER NOT NULL DEFAULT 1,
    has_rent_burden_data INTEGER NOT NULL DEFAULT 1,
    days_to_pending REAL NOT NULL DEFAULT 0,
    price_cut_share REAL NOT NULL DEFAULT 0,
    sale_to_list_ratio REAL NOT NULL DEFAULT 0,
    has_market_speed_data INTEGER NOT NULL DEFAULT 0,
    property_tax_rate REAL NOT NULL DEFAULT 0,
    has_property_tax_data INTEGER NOT NULL DEFAULT 0,
    forecast_home_mape REAL,
    forecast_rent_mape REAL,
    data_warnings TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS market_zips (
    market_id TEXT NOT NULL,
    zip_code TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    PRIMARY KEY (market_id, zip_code),
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS market_trends (
    market_id TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    month TEXT NOT NULL,
    home_value INTEGER NOT NULL,
    rent INTEGER NOT NULL,
    rent_burden REAL NOT NULL,
    vacancy_rate REAL NOT NULL,
    PRIMARY KEY (market_id, sort_order),
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS saved_markets (
    user_id TEXT NOT NULL,
    market_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, market_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS source_observations (
    source TEXT NOT NULL,
    metric TEXT NOT NULL,
    region_id TEXT NOT NULL,
    region_name TEXT NOT NULL,
    region_type TEXT NOT NULL,
    state TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    value REAL NOT NULL,
    loaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (source, metric, region_id, observed_at)
);

-- Market history pages read one source and state at a time.
CREATE INDEX IF NOT EXISTS idx_source_observations_source_state
ON source_observations (source, state);

CREATE TABLE IF NOT EXISTS market_metric_sources (
    market_id TEXT NOT NULL,
    metric_key TEXT NOT NULL,
    source TEXT NOT NULL,
    observed_at TEXT,
    loaded_at TEXT,
    methodology TEXT NOT NULL,
    derived_from TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (market_id, metric_key),
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS market_yearly_stats (
    market_id TEXT NOT NULL,
    year INTEGER NOT NULL,
    rental_vacancy REAL,
    rent_burden REAL,
    PRIMARY KEY (market_id, year),
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_usage (
    day TEXT NOT NULL,
    user_id TEXT NOT NULL,
    questions INTEGER NOT NULL DEFAULT 0,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cache_read_tokens INTEGER NOT NULL DEFAULT 0,
    cache_write_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (day, user_id)
);

CREATE TABLE IF NOT EXISTS forecast_backtests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    summary TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
    summary TEXT NOT NULL DEFAULT '{}'
);
"""


def describe_database() -> str:
    """Where data is going, for command output (never includes credentials)."""
    if DATABASE_URL:
        host = DATABASE_URL.split("@", 1)[-1].split("/", 1)[0] or "local socket"
        return f"Postgres at {host}"

    return f"SQLite at {DB_PATH}"


def get_connection() -> Connection:
    return connect(DATABASE_URL, DB_PATH, DB_SCHEMA)


@contextmanager
def database_connection(pipeline: bool = False) -> Iterator[Connection]:
    """A connection whose work is committed together, or rolled back on error.

    ``pipeline=True`` is for bulk writes (refresh promotions): on Postgres,
    statements are sent without waiting for each reply. Code inside must not
    rely on ``rowcount`` or ``lastrowid``.
    """
    connection = get_connection()

    try:
        with connection.pipeline() if pipeline else nullcontext():
            yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()


# Any constant shared by every PropSight process; see initialize_database.
SCHEMA_LOCK_ID = 7_141_985_301


def initialize_database() -> None:
    with database_connection() as connection:
        if connection.dialect == "postgres":
            # The API (on each deploy) and the scheduled refresh can start at
            # the same moment. "CREATE ... IF NOT EXISTS" is not safe when two
            # sessions run it at once, so take turns: the lock is held until
            # this transaction commits, and the second process then finds
            # everything already in place.
            connection.execute("SELECT pg_advisory_xact_lock(?)", (SCHEMA_LOCK_ID,))

        connection.executescript(SCHEMA)
        migrated = rename_affordability_columns(connection)
        ensure_column(
            connection,
            "markets",
            "has_vacancy_data",
            "INTEGER NOT NULL DEFAULT 1",
        )
        ensure_column(
            connection,
            "markets",
            "has_rent_burden_data",
            "INTEGER NOT NULL DEFAULT 1",
        )

        for column in ("days_to_pending", "price_cut_share", "sale_to_list_ratio"):
            ensure_column(connection, "markets", column, "REAL NOT NULL DEFAULT 0")

        ensure_column(
            connection,
            "markets",
            "has_market_speed_data",
            "INTEGER NOT NULL DEFAULT 0",
        )
        ensure_column(connection, "markets", "property_tax_rate", "REAL NOT NULL DEFAULT 0")
        ensure_column(
            connection,
            "markets",
            "has_property_tax_data",
            "INTEGER NOT NULL DEFAULT 0",
        )
        ensure_column(connection, "markets", "forecast_home_mape", "REAL")
        ensure_column(connection, "markets", "forecast_rent_mape", "REAL")
        ensure_column(connection, "markets", "data_warnings", "TEXT NOT NULL DEFAULT '[]'")

        if migrated:
            # Old values were an affordability index, not a rent burden
            # percentage; withdraw them until the next Census refresh.
            connection.execute(
                "UPDATE markets SET rent_burden = 0, has_rent_burden_data = 0"
            )
            connection.execute("UPDATE market_trends SET rent_burden = 0")
            connection.execute(
                "DELETE FROM market_metric_sources WHERE metric_key = 'affordabilityIndex'"
            )

        backfill_legacy_provenance(connection)
        clear_curated_housing_pressure(connection)


def table_columns(connection: Connection, table: str) -> set[str]:
    return connection.table_columns(table)


def rename_affordability_columns(connection: Connection) -> bool:
    """Move the old affordability-index columns to rent burden.

    Safe to re-run from a partly migrated database: SQLite applies each
    ALTER TABLE immediately, so an interrupted run can leave some columns
    renamed and others not, or both names present. Returns True when the old
    values still need clearing.
    """
    renames = [
        ("markets", "affordability_index", "rent_burden"),
        ("markets", "has_affordability_data", "has_rent_burden_data"),
        ("market_trends", "affordability", "rent_burden"),
    ]
    migrated = False

    for table, old_name, new_name in renames:
        columns = table_columns(connection, table)

        if old_name not in columns:
            continue

        if new_name in columns:
            # The old values are discarded below anyway.
            connection.execute(f"ALTER TABLE {table} DROP COLUMN {old_name}")
        else:
            connection.execute(
                f"ALTER TABLE {table} RENAME COLUMN {old_name} TO {new_name}"
            )

        migrated = True

    leftover = connection.execute(
        "SELECT 1 FROM market_metric_sources WHERE metric_key = 'affordabilityIndex' LIMIT 1"
    ).fetchone()
    return migrated or leftover is not None


def clear_curated_housing_pressure(connection: Connection) -> None:
    """Withdraw vacancy and rent burden values that never came from a source.

    The original seed markets shipped hand-entered vacancy and rent burden
    numbers. Those are marked unavailable until Census ACS data replaces them.
    """
    curated = {
        "vacancyRate": ("vacancy_rate", "has_vacancy_data", "vacancy_rate"),
        "rentBurden": (
            "rent_burden",
            "has_rent_burden_data",
            "rent_burden",
        ),
    }

    for metric_key, (column, flag, trend_column) in curated.items():
        market_ids = [
            row["market_id"]
            for row in connection.execute(
                """
                SELECT market_id FROM market_metric_sources
                WHERE metric_key = ? AND source = 'Legacy curated baseline'
                """,
                (metric_key,),
            )
        ]

        for market_id in market_ids:
            connection.execute(
                f"UPDATE markets SET {column} = 0, {flag} = 0 WHERE id = ?",
                (market_id,),
            )
            connection.execute(
                f"UPDATE market_trends SET {trend_column} = 0 WHERE market_id = ?",
                (market_id,),
            )
            connection.execute(
                """
                DELETE FROM market_metric_sources
                WHERE market_id = ? AND metric_key = ?
                """,
                (market_id, metric_key),
            )


def ensure_column(
    connection: Connection,
    table: str,
    column: str,
    definition: str,
) -> None:
    if column not in connection.table_columns(table):
        connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def upsert_metric_provenance(
    connection: Connection,
    market_id: str,
    metric_key: str,
    source: str,
    observed_at: str | None,
    loaded_at: str | None,
    methodology: str,
    derived_from: list[str] | None = None,
) -> None:
    if metric_key not in MARKET_METRIC_KEYS:
        raise ValueError(f"Unsupported market metric: {metric_key}")

    connection.execute(
        """
        INSERT INTO market_metric_sources (
            market_id, metric_key, source, observed_at, loaded_at,
            methodology, derived_from
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(market_id, metric_key) DO UPDATE SET
            source = excluded.source,
            observed_at = excluded.observed_at,
            loaded_at = excluded.loaded_at,
            methodology = excluded.methodology,
            derived_from = excluded.derived_from
        """,
        (
            market_id,
            metric_key,
            source,
            observed_at,
            loaded_at,
            methodology,
            json.dumps(derived_from or []),
        ),
    )


def backfill_legacy_provenance(connection: Connection) -> None:
    markets = connection.execute("SELECT * FROM markets").fetchall()
    loaded_at = datetime.now(timezone.utc).isoformat()

    for market in markets:
        trend = connection.execute(
            """
            SELECT month FROM market_trends
            WHERE market_id = ?
            ORDER BY sort_order DESC
            LIMIT 1
            """,
            (market["id"],),
        ).fetchone()
        observed_at = parse_display_month(trend["month"] if trend else None)
        available_metrics = [
            "typicalHomeValue",
            "typicalRent",
            "homeGrowthYoY",
            "rentGrowthYoY",
            "rentToPriceRatio",
            "population",
        ]

        if market["has_vacancy_data"]:
            available_metrics.append("vacancyRate")

        if market["has_rent_burden_data"]:
            available_metrics.append("rentBurden")

        for metric_key in available_metrics:
            connection.execute(
                """
                INSERT INTO market_metric_sources (
                    market_id, metric_key, source, observed_at, loaded_at,
                    methodology, derived_from
                ) VALUES (?, ?, ?, ?, ?, ?, '[]')
                ON CONFLICT (market_id, metric_key) DO NOTHING
                """,
                (
                    market["id"],
                    metric_key,
                    "Legacy curated baseline",
                    observed_at,
                    loaded_at,
                    LEGACY_METHODOLOGY[metric_key],
                ),
            )


def create_user(
    name: str,
    email: str,
    password_hash: str,
) -> dict[str, str] | None:
    user_id = uuid4().hex
    normalized_email = email.strip().lower()

    try:
        with database_connection() as connection:
            connection.execute(
                """
                INSERT INTO users (id, name, email, password_hash)
                VALUES (?, ?, ?, ?)
                """,
                (user_id, name.strip(), normalized_email, password_hash),
            )
    except INTEGRITY_ERRORS:
        return None

    return fetch_user_by_id(user_id)


def fetch_user_by_id(user_id: str) -> dict[str, str] | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT id, name, email, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

    return serialize_user(row) if row else None


def fetch_user_credentials(email: str) -> dict[str, str] | None:
    with database_connection() as connection:
        row = connection.execute(
            """
            SELECT id, name, email, password_hash, created_at
            FROM users
            WHERE lower(email) = lower(?)
            """,
            (email.strip().lower(),),
        ).fetchone()

    return dict(row) if row else None


def create_auth_session(user_id: str, lifetime_days: int = 30) -> str:
    token = secrets.token_urlsafe(32)
    token_hash = hash_session_token(token)
    expires_at = datetime.now(timezone.utc) + timedelta(days=lifetime_days)

    with database_connection() as connection:
        connection.execute(
            "DELETE FROM auth_sessions WHERE expires_at <= ?",
            (datetime.now(timezone.utc).isoformat(),),
        )
        connection.execute(
            """
            INSERT INTO auth_sessions (token_hash, user_id, expires_at)
            VALUES (?, ?, ?)
            """,
            (token_hash, user_id, expires_at.isoformat()),
        )

    return token


def fetch_user_by_session_token(token: str) -> dict[str, str] | None:
    if not token:
        return None

    now = datetime.now(timezone.utc).isoformat()

    with database_connection() as connection:
        connection.execute(
            "DELETE FROM auth_sessions WHERE expires_at <= ?",
            (now,),
        )
        row = connection.execute(
            """
            SELECT users.id, users.name, users.email, users.created_at
            FROM auth_sessions
            JOIN users ON users.id = auth_sessions.user_id
            WHERE auth_sessions.token_hash = ? AND auth_sessions.expires_at > ?
            """,
            (hash_session_token(token), now),
        ).fetchone()

    return serialize_user(row) if row else None


def delete_auth_session(token: str) -> None:
    if not token:
        return

    with database_connection() as connection:
        connection.execute(
            "DELETE FROM auth_sessions WHERE token_hash = ?",
            (hash_session_token(token),),
        )


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def serialize_user(row: Row) -> dict[str, str]:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "createdAt": row["created_at"],
    }


def market_count() -> int:
    with database_connection() as connection:
        row = connection.execute("SELECT COUNT(*) AS count FROM markets").fetchone()
        return int(row["count"] if row else 0)


def seed_database(markets: list[dict[str, Any]], reset: bool = False) -> int:
    """Insert seed markets and return how many were added.

    By default only markets that are missing are inserted, so existing
    markets, their Zillow/Census values, provenance, and users' saved markets
    are left untouched. ``reset=True`` deletes every market first; because of
    ON DELETE CASCADE that also removes saved markets and metric provenance.
    """
    initialize_database()
    inserted = 0

    with database_connection() as connection:
        if reset:
            connection.execute("DELETE FROM market_trends")
            connection.execute("DELETE FROM market_zips")
            connection.execute("DELETE FROM markets")

        existing_ids = {
            row["id"] for row in connection.execute("SELECT id FROM markets")
        }

        for market in markets:
            if market["id"] in existing_ids:
                continue

            inserted += 1
            metrics = market["metrics"]
            geo = market["geo"]
            bounds = geo["bounds"]
            center = geo["center"]
            region_type = geo["feature"]["properties"].get("regionType", "city")

            connection.execute(
                """
                INSERT INTO markets (
                    id, city, state, metro, county, population, overview,
                    typical_home_value, typical_rent, home_growth_yoy,
                    rent_growth_yoy, vacancy_rate, rent_burden,
                    rent_to_price_ratio, latitude, longitude, bound_north,
                    bound_south, bound_east, bound_west, region_type,
                    has_vacancy_data, has_rent_burden_data
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)
                """,
                (
                    market["id"],
                    market["city"],
                    market["state"],
                    market["metro"],
                    market["county"],
                    market["population"],
                    market["overview"],
                    metrics["typicalHomeValue"],
                    metrics["typicalRent"],
                    metrics["homeGrowthYoY"],
                    metrics["rentGrowthYoY"],
                    metrics["rentToPriceRatio"],
                    center["latitude"],
                    center["longitude"],
                    bounds["north"],
                    bounds["south"],
                    bounds["east"],
                    bounds["west"],
                    region_type,
                ),
            )

            connection.executemany(
                """
                INSERT INTO market_zips (market_id, zip_code, sort_order)
                VALUES (?, ?, ?)
                """,
                [
                    (market["id"], zip_code, index)
                    for index, zip_code in enumerate(market["zipSamples"])
                ],
            )

            connection.executemany(
                """
                INSERT INTO market_trends (
                    market_id, sort_order, month, home_value, rent,
                    rent_burden, vacancy_rate
                )
                VALUES (?, ?, ?, ?, ?, 0, 0)
                """,
                [
                    (
                        market["id"],
                        index,
                        trend_point["month"],
                        trend_point["homeValue"],
                        trend_point["rent"],
                    )
                    for index, trend_point in enumerate(market["trend"])
                ],
            )

        backfill_legacy_provenance(connection)

    return inserted


def ensure_seeded(markets: list[dict[str, Any]]) -> None:
    initialize_database()

    if market_count() == 0:
        seed_database(markets)


def insert_catalog_markets(markets: list[dict[str, Any]]) -> list[str]:
    inserted: list[str] = []

    with database_connection() as connection:
        for market in markets:
            if connection.execute(
                "SELECT 1 FROM markets WHERE id = ?",
                (market["id"],),
            ).fetchone():
                connection.execute(
                    "UPDATE markets SET population = ? WHERE id = ?",
                    (market["population"], market["id"]),
                )
                persist_market_provenance(connection, market)
                continue

            metrics = market["metrics"]
            geo = market["geo"]
            bounds = geo["bounds"]
            center = geo["center"]
            connection.execute(
                """
                INSERT INTO markets (
                    id, city, state, metro, county, population, overview,
                    typical_home_value, typical_rent, home_growth_yoy,
                    rent_growth_yoy, vacancy_rate, rent_burden,
                    rent_to_price_ratio, latitude, longitude, bound_north,
                    bound_south, bound_east, bound_west, region_type,
                    has_vacancy_data, has_rent_burden_data
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    market["id"], market["city"], market["state"],
                    market["metro"], market["county"], market["population"],
                    market["overview"], metrics["typicalHomeValue"],
                    metrics["typicalRent"], metrics["homeGrowthYoY"],
                    metrics["rentGrowthYoY"], 0, 0,
                    metrics["rentToPriceRatio"], center["latitude"],
                    center["longitude"], bounds["north"], bounds["south"],
                    bounds["east"], bounds["west"], "city", 0, 0,
                ),
            )
            connection.executemany(
                """
                INSERT INTO market_trends (
                    market_id, sort_order, month, home_value, rent,
                    rent_burden, vacancy_rate
                ) VALUES (?, ?, ?, ?, ?, 0, 0)
                """,
                [
                    (
                        market["id"], index, point["month"],
                        point["homeValue"], point["rent"],
                    )
                    for index, point in enumerate(market["trend"])
                ],
            )
            persist_market_provenance(connection, market)
            inserted.append(market["id"])

        backfill_legacy_provenance(connection)

    return inserted


def persist_market_provenance(
    connection: Connection,
    market: dict[str, Any],
) -> None:
    for metric_key, provenance in market.get("provenance", {}).items():
        upsert_metric_provenance(
            connection,
            market["id"],
            metric_key,
            provenance["source"],
            provenance.get("observedAt"),
            provenance.get("loadedAt"),
            provenance["methodology"],
            provenance.get("derivedFrom"),
        )


def fetch_market(market_id: str) -> dict[str, Any] | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT * FROM markets WHERE id = ?",
            (market_id,),
        ).fetchone()

        if row is None:
            return None

        return serialize_markets(connection, [row])[0]


def fetch_markets_by_ids(market_ids: list[str]) -> list[dict[str, Any]]:
    if not market_ids:
        return []

    requested_order = {market_id: index for index, market_id in enumerate(market_ids)}

    with database_connection() as connection:
        placeholders = ", ".join("?" for _ in market_ids)
        rows = connection.execute(
            f"SELECT * FROM markets WHERE id IN ({placeholders})",
            market_ids,
        ).fetchall()

        markets = serialize_markets(connection, rows)

    return sorted(markets, key=lambda market: requested_order[market["id"]])


def fetch_all_markets() -> list[dict[str, Any]]:
    with database_connection() as connection:
        rows = connection.execute(
            # Largest cities first: the most useful default order for browsing.
            "SELECT * FROM markets ORDER BY population DESC, city ASC",
        ).fetchall()

        return serialize_markets(connection, rows)


def fetch_saved_markets(user_id: str) -> list[dict[str, Any]]:
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT markets.*
            FROM saved_markets
            JOIN markets ON markets.id = saved_markets.market_id
            WHERE saved_markets.user_id = ?
            ORDER BY saved_markets.created_at DESC, markets.city ASC
            """,
            (user_id,),
        ).fetchall()

        return serialize_markets(connection, rows)


def fetch_saved_market_ids(user_id: str) -> list[str]:
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT market_id
            FROM saved_markets
            WHERE user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,),
        ).fetchall()

        return [row["market_id"] for row in rows]


def save_market_for_user(user_id: str, market_id: str) -> bool:
    if fetch_market(market_id) is None:
        return False

    with database_connection() as connection:
        connection.execute(
            """
            INSERT INTO saved_markets (user_id, market_id)
            VALUES (?, ?)
            ON CONFLICT (user_id, market_id) DO NOTHING
            """,
            (user_id, market_id),
        )

    return True


def delete_saved_market_for_user(user_id: str, market_id: str) -> None:
    with database_connection() as connection:
        connection.execute(
            """
            DELETE FROM saved_markets
            WHERE user_id = ? AND market_id = ?
            """,
            (user_id, market_id),
        )


def upsert_source_observations(observations: list[SourceObservation]) -> int:
    if not observations:
        return 0

    with database_connection() as connection:
        connection.executemany(
            """
            INSERT INTO source_observations (
                source, metric, region_id, region_name, region_type,
                state, observed_at, value
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(source, metric, region_id, observed_at)
            DO UPDATE SET
                region_name = excluded.region_name,
                region_type = excluded.region_type,
                state = excluded.state,
                value = excluded.value,
                loaded_at = CURRENT_TIMESTAMP
            """,
            [
                (
                    observation.source,
                    observation.metric,
                    observation.region_id,
                    observation.region_name,
                    observation.region_type,
                    observation.state,
                    observation.date,
                    observation.value,
                )
                for observation in observations
            ],
        )

    return len(observations)


def replace_source_observations(
    observations_by_key: dict[tuple[str, str], list[SourceObservation]],
) -> int:
    """Swap the staged rows for each (source, metric) pair in one transaction.

    Either every pair is replaced or, if anything fails, none are, so a
    refresh never leaves staging half old and half new.
    """
    rows = [
        (
            observation.source,
            observation.metric,
            observation.region_id,
            observation.region_name,
            observation.region_type,
            observation.state,
            observation.date,
            observation.value,
        )
        for observations in observations_by_key.values()
        for observation in observations
    ]

    with database_connection(pipeline=True) as connection:
        for source, metric in observations_by_key:
            connection.execute(
                "DELETE FROM source_observations WHERE source = ? AND metric = ?",
                (source, metric),
            )

        connection.executemany(
            """
            INSERT INTO source_observations (
                source, metric, region_id, region_name, region_type,
                state, observed_at, value
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (source, metric, region_id, observed_at) DO UPDATE SET
                region_name = excluded.region_name,
                region_type = excluded.region_type,
                state = excluded.state,
                value = excluded.value
            """,
            rows,
        )

    return len(rows)


def count_source_observations(source: str, metric: str | None = None) -> int:
    with database_connection() as connection:
        if metric is None:
            row = connection.execute(
                "SELECT COUNT(*) AS count FROM source_observations WHERE source = ?",
                (source,),
            ).fetchone()
        else:
            row = connection.execute(
                """
                SELECT COUNT(*) AS count FROM source_observations
                WHERE source = ? AND metric = ?
                """,
                (source, metric),
            ).fetchone()

    return int(row["count"] if row else 0)


def start_pipeline_run() -> int:
    with database_connection() as connection:
        row = connection.execute(
            """
            INSERT INTO pipeline_runs (started_at, status) VALUES (?, 'running')
            RETURNING id
            """,
            (datetime.now(timezone.utc).isoformat(),),
        ).fetchone()

    return int(row["id"])


def finish_pipeline_run(run_id: int, status: str, summary: dict[str, Any]) -> None:
    with database_connection() as connection:
        connection.execute(
            """
            UPDATE pipeline_runs
            SET finished_at = ?, status = ?, summary = ?
            WHERE id = ?
            """,
            (
                datetime.now(timezone.utc).isoformat(),
                status,
                json.dumps(summary),
                run_id,
            ),
        )


def fetch_latest_pipeline_run(status: str | None = None) -> dict[str, Any] | None:
    query = "SELECT * FROM pipeline_runs"
    params: tuple[str, ...] = ()

    if status:
        query += " WHERE status = ?"
        params = (status,)

    with database_connection() as connection:
        row = connection.execute(
            f"{query} ORDER BY id DESC LIMIT 1",
            params,
        ).fetchone()

    if row is None:
        return None

    return {
        "id": row["id"],
        "startedAt": row["started_at"],
        "finishedAt": row["finished_at"],
        "status": row["status"],
        "summary": json.loads(row["summary"]),
    }


def delete_source_observations(source: str, metric: str | None = None) -> int:
    with database_connection() as connection:
        if metric:
            cursor = connection.execute(
                "DELETE FROM source_observations WHERE source = ? AND metric = ?",
                (source, metric),
            )
        else:
            cursor = connection.execute(
                "DELETE FROM source_observations WHERE source = ?",
                (source,),
            )

    return cursor.rowcount


def summarize_source_observations() -> list[dict[str, Any]]:
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT
                source,
                metric,
                COUNT(*) AS observations,
                COUNT(DISTINCT region_id) AS regions,
                MIN(observed_at) AS firstDate,
                MAX(observed_at) AS lastDate,
                MAX(loaded_at) AS lastLoadedAt
            FROM source_observations
            GROUP BY source, metric
            ORDER BY source, metric
            """
        ).fetchall()

    return [dict(row) for row in rows]


def get_data_source_status() -> dict[str, Any]:
    with database_connection() as connection:
        catalog_row = connection.execute(
            "SELECT COUNT(*) AS markets FROM markets"
        ).fetchone()
        observation_row = connection.execute(
            "SELECT COUNT(*) AS observations FROM source_observations"
        ).fetchone()

    sources = summarize_source_observations()

    return {
        "catalog": {
            "markets": int(catalog_row["markets"] if catalog_row else 0),
            "sourceObservations": int(
                observation_row["observations"] if observation_row else 0
            ),
        },
        "sources": sources,
        "lastRun": fetch_latest_pipeline_run(),
        "lastSuccessfulRun": fetch_latest_pipeline_run("succeeded"),
    }


def promote_zillow_observations() -> dict[str, Any]:
    metric_aliases = {
        "zhvi": "home_value",
        "home_value": "home_value",
        "zori": "rent",
        "rent": "rent",
    }

    with database_connection(pipeline=True) as connection:
        rows = connection.execute(
            """
            SELECT metric, region_id, region_name, state, observed_at, value,
                   loaded_at
            FROM source_observations
            WHERE source = 'zillow'
            ORDER BY region_name, state, observed_at
            """
        ).fetchall()
        market_rows = connection.execute("SELECT * FROM markets").fetchall()
        market_lookup = {
            place_match_key(row["city"], row["state"]): row
            for row in market_rows
        }
        grouped: dict[tuple[str, str], dict[str, Any]] = {}

        for row in rows:
            canonical_metric = metric_aliases.get(normalize(row["metric"]))

            if canonical_metric is None:
                continue

            key = place_match_key(row["region_name"], row["state"])
            region = grouped.setdefault(
                key,
                {
                    "regionId": row["region_id"],
                    "regionName": row["region_name"],
                    "state": row["state"],
                    "home_value": {},
                    "rent": {},
                    "home_value_metadata": {},
                    "rent_metadata": {},
                },
            )
            month = row["observed_at"][:7]
            region[canonical_metric][month] = float(row["value"])
            region[f"{canonical_metric}_metadata"][month] = {
                "observedAt": row["observed_at"],
                "loadedAt": row["loaded_at"],
            }

        promoted: list[str] = []
        skipped: list[dict[str, str]] = []

        for key, region in grouped.items():
            market = market_lookup.get(key)

            if market is None:
                skipped.append(
                    {
                        "region": f"{region['regionName']}, {region['state']}",
                        "reason": "No matching geocoded market exists in the catalog.",
                    }
                )
                continue

            home_series: dict[str, float] = region["home_value"]
            rent_series: dict[str, float] = region["rent"]
            common_months = sorted(set(home_series) & set(rent_series))

            if not common_months:
                skipped.append(
                    {
                        "region": f"{region['regionName']}, {region['state']}",
                        "reason": "Both home-value and rent observations are required.",
                    }
                )
                continue

            latest_month = common_months[-1]
            latest_home_value = round(home_series[latest_month])
            latest_rent = round(rent_series[latest_month])
            home_growth = calculate_year_over_year_growth(
                home_series,
                latest_month,
                float(market["home_growth_yoy"]),
            )
            rent_growth = calculate_year_over_year_growth(
                rent_series,
                latest_month,
                float(market["rent_growth_yoy"]),
            )
            rent_to_price = round((latest_rent * 12 / latest_home_value) * 100, 2)

            connection.execute(
                """
                UPDATE markets
                SET typical_home_value = ?, typical_rent = ?,
                    home_growth_yoy = ?, rent_growth_yoy = ?,
                    rent_to_price_ratio = ?
                WHERE id = ?
                """,
                (
                    latest_home_value,
                    latest_rent,
                    home_growth,
                    rent_growth,
                    rent_to_price,
                    market["id"],
                ),
            )
            connection.execute(
                "DELETE FROM market_trends WHERE market_id = ?",
                (market["id"],),
            )
            trend_months = common_months[-12:]
            connection.executemany(
                """
                INSERT INTO market_trends (
                    market_id, sort_order, month, home_value, rent,
                    rent_burden, vacancy_rate
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        market["id"],
                        index,
                        format_month(month),
                        round(home_series[month]),
                        round(rent_series[month]),
                        float(market["rent_burden"]),
                        float(market["vacancy_rate"]),
                    )
                    for index, month in enumerate(trend_months)
                ],
            )
            home_metadata = region["home_value_metadata"][latest_month]
            rent_metadata = region["rent_metadata"][latest_month]
            upsert_metric_provenance(
                connection,
                market["id"],
                "typicalHomeValue",
                "Zillow Research ZHVI",
                home_metadata["observedAt"],
                home_metadata["loadedAt"],
                "Typical home value for the 35th to 65th percentile, smoothed and seasonally adjusted.",
            )
            upsert_metric_provenance(
                connection,
                market["id"],
                "homeGrowthYoY",
                "Zillow Research ZHVI",
                home_metadata["observedAt"],
                home_metadata["loadedAt"],
                "Year-over-year percent change in the Zillow Home Value Index.",
                ["typicalHomeValue"],
            )
            upsert_metric_provenance(
                connection,
                market["id"],
                "typicalRent",
                "Zillow Research ZORI",
                rent_metadata["observedAt"],
                rent_metadata["loadedAt"],
                "Typical observed market-rate rent, weighted to the rental housing stock.",
            )
            upsert_metric_provenance(
                connection,
                market["id"],
                "rentGrowthYoY",
                "Zillow Research ZORI",
                rent_metadata["observedAt"],
                rent_metadata["loadedAt"],
                "Year-over-year percent change in the Zillow Observed Rent Index.",
                ["typicalRent"],
            )
            upsert_metric_provenance(
                connection,
                market["id"],
                "rentToPriceRatio",
                "Derived from Zillow Research",
                max(home_metadata["observedAt"], rent_metadata["observedAt"]),
                max(home_metadata["loadedAt"], rent_metadata["loadedAt"]),
                "Annualized typical rent divided by typical home value.",
                ["typicalRent", "typicalHomeValue"],
            )
            promoted.append(market["id"])

    return {
        "source": "zillow",
        "regionsEvaluated": len(grouped),
        "marketsPromoted": len(promoted),
        "marketIds": promoted,
        "skipped": skipped,
    }


def latest_place_metrics(
    rows: list[Row],
) -> dict[tuple[str, str], dict[str, tuple[str, float, str]]]:
    """Group staged place rows by (city, state), keeping each metric's latest value.

    A few states have two places with the same name (for example a city and a
    village). When that happens the larger place is kept, since catalog
    markets are major cities.
    """
    by_region: dict[str, dict[str, Any]] = {}

    for row in rows:
        region = by_region.setdefault(
            row["region_id"],
            {
                "key": place_match_key(row["region_name"], row["state"]),
                "metrics": {},
            },
        )
        current = region["metrics"].get(row["metric"])

        if current is None or row["observed_at"] > current[0]:
            region["metrics"][row["metric"]] = (
                row["observed_at"],
                float(row["value"]),
                row["loaded_at"],
            )

    by_key: dict[tuple[str, str], dict[str, tuple[str, float, str]]] = {}

    for region in by_region.values():
        existing = by_key.get(region["key"])
        size = region["metrics"].get("population", ("", 0.0, ""))[1]

        if existing is None or size > existing.get("population", ("", 0.0, ""))[1]:
            by_key[region["key"]] = region["metrics"]

    return by_key


def set_trend_metric_all_months(
    connection: Connection,
    market_id: str,
    column: str,
    value: float,
) -> None:
    """Store a snapshot metric on every trend month.

    ACS values are 5-year estimates with no monthly history, so every month
    carries the same value. The dashboard shows an unchanging series as a
    current snapshot instead of drawing it as a trend.
    """
    if column not in {"rent_burden", "vacancy_rate"}:
        raise ValueError(f"Unsupported trend metric: {column}")

    connection.execute(
        f"UPDATE market_trends SET {column} = ? WHERE market_id = ?",
        (value, market_id),
    )


ACS_SURVEYS = {
    # staged source -> (provenance label, survey description for a year,
    #                   whether it sets the headline rental vacancy rate)
    "census_acs": (
        "U.S. Census ACS",
        lambda year: f"ACS {year - 4}-{year} 5-year estimates",
        True,
    ),
    # The 1-year survey publishes rental vacancy detail for only about a third
    # of these cities, so headline vacancy stays on the 5-year survey for all
    # of them (comparable across cities); 1-year vacancy appears only in the
    # yearly history.
    "census_acs1": (
        "U.S. Census ACS 1-year",
        lambda year: f"ACS {year} 1-year estimate (wider margin of error than the 5-year survey)",
        False,
    ),
}


def rental_vacancy_rate(
    renter_units: float | None,
    for_rent: float | None,
    rented_not_occupied: float | None,
) -> float | None:
    """Vacant-for-rent units as a percent of the rental stock, or None."""
    stock = (renter_units or 0) + (for_rent or 0) + (rented_not_occupied or 0)

    if for_rent is None or renter_units is None or not stock:
        return None

    return round(for_rent / stock * 100, 2)


def promote_census_observations(source: str = "census_acs") -> dict[str, Any]:
    """Apply the latest staged ACS year to each market.

    Run for the 5-year survey first, then the 1-year survey: cities with
    1-year data (65,000+ people) get its more current figures, and the rest
    keep their 5-year figures.
    """
    label, describe_survey, sets_vacancy = ACS_SURVEYS[source]

    with database_connection(pipeline=True) as connection:
        rows = connection.execute(
            """
            SELECT region_id, metric, region_name, state, observed_at, value,
                   loaded_at
            FROM source_observations
            WHERE source = ?
              AND observed_at = (
                  SELECT MAX(observed_at) FROM source_observations WHERE source = ?
              )
            """,
            (source, source),
        ).fetchall()
        markets = connection.execute("SELECT * FROM markets").fetchall()
        market_lookup = {
            place_match_key(row["city"], row["state"]): row
            for row in markets
        }
        grouped = latest_place_metrics(rows)
        promoted: list[str] = []
        skipped: list[dict[str, str]] = []

        for key, metrics in grouped.items():
            market = market_lookup.get(key)

            if market is None:
                continue

            def value(metric: str) -> float | None:
                entry = metrics.get(metric)
                return entry[1] if entry else None

            observed_at, _, loaded_at = next(iter(metrics.values()))
            survey_year = int(observed_at[:4])
            survey = describe_survey(survey_year)
            updates: dict[str, float | int] = {}
            provenance: list[tuple[str, str, str, list[str]]] = []

            population = value("population")
            renter_units = value("renterOccupiedUnits")
            for_rent = value("forRentUnits")
            rented_not_occupied = value("rentedNotOccupiedUnits")
            rent_burden = value("medianRentBurden")
            real_estate_taxes = value("medianRealEstateTaxes")
            owner_home_value = value("medianOwnerHomeValue")

            if population is not None:
                updates["population"] = round(population)
                provenance.append(
                    (
                        "population",
                        label,
                        f"Total population, {survey}.",
                        [],
                    )
                )

            vacancy = (
                rental_vacancy_rate(renter_units, for_rent, rented_not_occupied)
                if sets_vacancy
                else None
            )

            if vacancy is not None:
                updates["vacancy_rate"] = vacancy
                updates["has_vacancy_data"] = 1
                provenance.append(
                    (
                        "vacancyRate",
                        label,
                        "Rental vacancy rate: vacant units for rent divided by "
                        "renter-occupied, for-rent, and rented-but-unoccupied "
                        f"units, {survey}.",
                        [],
                    )
                )
            elif sets_vacancy:
                skipped.append(
                    {
                        "region": f"{market['city']}, {market['state']}",
                        "reason": "Rental vacancy inputs are missing.",
                    }
                )

            if rent_burden is not None:
                updates["rent_burden"] = round(rent_burden, 1)
                updates["has_rent_burden_data"] = 1
                provenance.append(
                    (
                        "rentBurden",
                        label,
                        "Rent-to-income: median gross rent as a percentage of household "
                        f"income for renter households (table B25071), {survey}. Above "
                        "30% means the median renter household is cost-burdened; the Census tops "
                        "this measure out at 50%.",
                        [],
                    )
                )

            if real_estate_taxes and owner_home_value:
                updates["property_tax_rate"] = round(
                    real_estate_taxes / owner_home_value * 100, 2
                )
                updates["has_property_tax_data"] = 1
                top_coded = real_estate_taxes >= CENSUS_TAX_TOP_CODE
                provenance.append(
                    (
                        "propertyTaxRate",
                        f"Derived from {label}",
                        "Median real estate taxes paid divided by median home value "
                        f"for owner-occupied homes (tables B25103, B25077), {survey}. "
                        + (
                            "Census caps reported taxes at $10,000+, so this rate "
                            "is a lower bound. "
                            if top_coded
                            else ""
                        )
                        + "Investors without a homestead exemption may pay more.",
                        [],
                    )
                )

            if not updates:
                continue

            assignments = ", ".join(f"{column} = ?" for column in updates)
            connection.execute(
                f"UPDATE markets SET {assignments} WHERE id = ?",
                [*updates.values(), market["id"]],
            )

            if "vacancy_rate" in updates:
                set_trend_metric_all_months(
                    connection,
                    market["id"],
                    "vacancy_rate",
                    float(updates["vacancy_rate"]),
                )

            if "rent_burden" in updates:
                set_trend_metric_all_months(
                    connection,
                    market["id"],
                    "rent_burden",
                    float(updates["rent_burden"]),
                )

            for metric_key, source, methodology, derived_from in provenance:
                upsert_metric_provenance(
                    connection,
                    market["id"],
                    metric_key,
                    source,
                    observed_at,
                    loaded_at,
                    methodology,
                    derived_from,
                )

            promoted.append(market["id"])

    return {
        "source": source,
        "regionsEvaluated": len(grouped),
        "marketsPromoted": len(promoted),
        "marketIds": promoted,
        "skipped": skipped,
    }


def promote_metro_market_speed() -> dict[str, Any]:
    """Give each city its metro's latest Zillow market-speed metrics."""
    with database_connection(pipeline=True) as connection:
        rows = connection.execute(
            """
            SELECT metric, region_name, observed_at, value, loaded_at
            FROM source_observations
            WHERE source = 'zillow_metro'
            """
        ).fetchall()
        latest: dict[tuple[str, str], tuple[str, float, str]] = {}

        for row in rows:
            key = (row["region_name"], row["metric"])
            current = latest.get(key)

            if current is None or row["observed_at"] > current[0]:
                latest[key] = (row["observed_at"], float(row["value"]), row["loaded_at"])

        markets = connection.execute("SELECT id, metro, state FROM markets").fetchall()
        promoted: list[str] = []
        skipped: list[dict[str, str]] = []

        for market in markets:
            metro = metro_short_name(market["metro"], market["state"])
            values = {
                metric: latest[(metro, metric)]
                for metric in METRO_MARKET_SPEED
                if (metro, metric) in latest
            }

            if len(values) < len(METRO_MARKET_SPEED):
                skipped.append(
                    {
                        "region": f"{market['id']} ({metro})",
                        "reason": "Zillow has no complete market-speed data for this metro.",
                    }
                )
                connection.execute(
                    "UPDATE markets SET has_market_speed_data = 0 WHERE id = ?",
                    (market["id"],),
                )
                continue

            for metric, (observed_at, value, loaded_at) in values.items():
                column, metric_key, multiplier, methodology = METRO_MARKET_SPEED[metric]
                connection.execute(
                    f"UPDATE markets SET {column} = ? WHERE id = ?",
                    (round(value * multiplier, 1), market["id"]),
                )
                upsert_metric_provenance(
                    connection,
                    market["id"],
                    metric_key,
                    "Zillow Research (metro)",
                    observed_at,
                    loaded_at,
                    methodology.format(metro=metro),
                )

            connection.execute(
                "UPDATE markets SET has_market_speed_data = 1 WHERE id = ?",
                (market["id"],),
            )
            promoted.append(market["id"])

    return {
        "source": "zillow_metro",
        "regionsEvaluated": len({metro for metro, _ in latest}),
        "marketsPromoted": len(promoted),
        "marketIds": promoted,
        "skipped": skipped,
    }


ZILLOW_SERIES_ALIASES = {"zhvi": "zhvi", "home_value": "zhvi", "zori": "zori", "rent": "zori"}


def load_zillow_series_by_market() -> dict[str, dict[str, dict[str, float]]]:
    """Each market's full staged Zillow history: {market_id: {"zhvi"|"zori": {"YYYY-MM": value}}}."""
    with database_connection() as connection:
        markets = connection.execute("SELECT id, city, state FROM markets").fetchall()
        rows = connection.execute(
            """
            SELECT metric, region_name, state, observed_at, value
            FROM source_observations
            WHERE source = 'zillow'
            """
        ).fetchall()

    market_by_key = {place_match_key(m["city"], m["state"]): m["id"] for m in markets}
    series: dict[str, dict[str, dict[str, float]]] = {}

    for row in rows:
        market_id = market_by_key.get(place_match_key(row["region_name"], row["state"]))
        metric = ZILLOW_SERIES_ALIASES.get(row["metric"])

        if market_id is None or metric is None:
            continue

        series.setdefault(market_id, {}).setdefault(metric, {})[row["observed_at"][:7]] = float(
            row["value"]
        )

    return series


def store_backtest(result: dict[str, Any]) -> None:
    """Save a backtest run and each market's accuracy and data warnings."""
    with database_connection(pipeline=True) as connection:
        connection.execute(
            "INSERT INTO forecast_backtests (created_at, summary) VALUES (?, ?)",
            (datetime.now(timezone.utc).isoformat(), json.dumps(result["summary"])),
        )
        connection.execute(
            """
            UPDATE markets
            SET forecast_home_mape = NULL, forecast_rent_mape = NULL, data_warnings = '[]'
            """
        )
        connection.executemany(
            """
            UPDATE markets
            SET forecast_home_mape = ?, forecast_rent_mape = ?, data_warnings = ?
            WHERE id = ?
            """,
            [
                (
                    market["homeValueMape3m"],
                    market["rentMape3m"],
                    json.dumps(market["warnings"]),
                    market_id,
                )
                for market_id, market in result["markets"].items()
            ],
        )


def fetch_market_history(market_id: str) -> dict[str, Any] | None:
    """A market's full monthly Zillow history (home values since 2000, rents since 2015)."""
    with database_connection() as connection:
        market = connection.execute(
            "SELECT id, city, state FROM markets WHERE id = ?", (market_id,)
        ).fetchone()

        if market is None:
            return None

        # Narrow by state with the index, then match the city by name.
        rows = connection.execute(
            """
            SELECT metric, region_name, state, observed_at, value, loaded_at
            FROM source_observations
            WHERE source = 'zillow' AND state = ?
            """,
            (market["state"],),
        ).fetchall()

    key = place_match_key(market["city"], market["state"])
    series: dict[str, dict[str, float]] = {"zhvi": {}, "zori": {}}
    loaded_at: str | None = None

    for row in rows:
        metric = ZILLOW_SERIES_ALIASES.get(row["metric"])

        if metric and place_match_key(row["region_name"], row["state"]) == key:
            series[metric][row["observed_at"][:7]] = round(float(row["value"]))
            loaded_at = max(loaded_at or "", row["loaded_at"] or "")

    def points(metric: str) -> list[dict[str, Any]]:
        return [{"month": month, "value": value} for month, value in sorted(series[metric].items())]

    return {
        "marketId": market["id"],
        "homeValue": points("zhvi"),
        "rent": points("zori"),
        "sources": {
            "homeValue": "Zillow Home Value Index (ZHVI), typical home, smoothed and seasonally adjusted",
            "rent": "Zillow Observed Rent Index (ZORI), typical market-rate rent, smoothed",
        },
        "loadedAt": loaded_at,
    }


def fetch_mortgage_rate_history() -> list[dict[str, Any]]:
    """Monthly average of the weekly 30-year mortgage rate (Freddie Mac PMMS)."""
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT observed_at, value FROM source_observations
            WHERE source = 'fred' AND metric = 'mortgageRate30'
            ORDER BY observed_at
            """
        ).fetchall()

    months: dict[str, list[float]] = {}

    for row in rows:
        months.setdefault(row["observed_at"][:7], []).append(float(row["value"]))

    return [
        {"month": month, "value": round(sum(values) / len(values), 2)}
        for month, values in months.items()
    ]


def fetch_latest_backtest() -> dict[str, Any] | None:
    with database_connection() as connection:
        row = connection.execute(
            "SELECT created_at, summary FROM forecast_backtests ORDER BY id DESC LIMIT 1"
        ).fetchone()

    if row is None:
        return None

    return {"createdAt": row["created_at"], **json.loads(row["summary"])}


def utc_day() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def agent_questions_today(user_id: str) -> dict[str, int]:
    """Questions asked today (UTC) by this user, by all guests, and by everyone.

    Guests are stored with ids starting ``guest:`` (see app.agent_asker).
    """
    with database_connection() as connection:
        mine = connection.execute(
            "SELECT questions FROM agent_usage WHERE day = ? AND user_id = ?",
            (utc_day(), str(user_id)),
        ).fetchone()
        totals = connection.execute(
            """
            SELECT COALESCE(SUM(questions), 0) AS total,
                   COALESCE(SUM(CASE WHEN user_id LIKE 'guest:%' THEN questions ELSE 0 END), 0)
                       AS guests
            FROM agent_usage WHERE day = ?
            """,
            (utc_day(),),
        ).fetchone()

    return {
        "user": int(mine["questions"]) if mine else 0,
        "guests": int(totals["guests"]),
        "all": int(totals["total"]),
    }


def record_agent_usage(
    user_id: str,
    questions: int = 0,
    usage: dict[str, int] | None = None,
    cost: float = 0.0,
) -> None:
    """Add a question and/or its token usage and cost to today's totals."""
    usage = usage or {}

    with database_connection() as connection:
        connection.execute(
            """
            INSERT INTO agent_usage (
                day, user_id, questions, input_tokens, output_tokens,
                cache_read_tokens, cache_write_tokens, cost_usd
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (day, user_id) DO UPDATE SET
                questions = agent_usage.questions + excluded.questions,
                input_tokens = agent_usage.input_tokens + excluded.input_tokens,
                output_tokens = agent_usage.output_tokens + excluded.output_tokens,
                cache_read_tokens = agent_usage.cache_read_tokens + excluded.cache_read_tokens,
                cache_write_tokens = agent_usage.cache_write_tokens + excluded.cache_write_tokens,
                cost_usd = agent_usage.cost_usd + excluded.cost_usd
            """,
            (
                utc_day(),
                user_id,
                questions,
                usage.get("input", 0),
                usage.get("output", 0),
                usage.get("cache_read", 0),
                usage.get("cache_write", 0),
                cost,
            ),
        )


def fetch_economic_indicators() -> dict[str, Any]:
    """Latest value of each national series (currently the 30-year mortgage rate)."""
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT metric, region_id, observed_at, value, loaded_at
            FROM source_observations AS outer_row
            WHERE source = 'fred'
              AND observed_at = (
                  SELECT MAX(observed_at) FROM source_observations
                  WHERE source = 'fred' AND metric = outer_row.metric
              )
            """
        ).fetchall()

    return {
        row["metric"]: {
            "value": row["value"],
            "observedAt": row["observed_at"],
            "seriesId": row["region_id"].split(":", 1)[-1],
            "source": "Freddie Mac PMMS",
            "loadedAt": row["loaded_at"],
        }
        for row in rows
    }


def promote_acs1_history() -> dict[str, Any]:
    """Store each market's yearly rental vacancy and rent burden (ACS 1-year)."""
    with database_connection(pipeline=True) as connection:
        rows = connection.execute(
            """
            SELECT region_id, metric, region_name, state, observed_at, value, loaded_at
            FROM source_observations
            WHERE source = 'census_acs1'
            """
        ).fetchall()
        markets = connection.execute("SELECT id, city, state FROM markets").fetchall()
        market_by_key = {place_match_key(m["city"], m["state"]): m["id"] for m in markets}
        rows_by_year: dict[int, list[Row]] = {}

        for row in rows:
            rows_by_year.setdefault(int(row["observed_at"][:4]), []).append(row)

        history: list[tuple[str, int, float | None, float | None]] = []

        for year, year_rows in sorted(rows_by_year.items()):
            for key, metrics in latest_place_metrics(year_rows).items():
                market_id = market_by_key.get(key)

                if market_id is None:
                    continue

                def value(metric: str) -> float | None:
                    entry = metrics.get(metric)
                    return entry[1] if entry else None

                vacancy = rental_vacancy_rate(
                    value("renterOccupiedUnits"),
                    value("forRentUnits"),
                    value("rentedNotOccupiedUnits"),
                )
                burden = value("medianRentBurden")

                if vacancy is not None or burden is not None:
                    history.append((market_id, year, vacancy, burden))

        connection.execute("DELETE FROM market_yearly_stats")
        connection.executemany(
            """
            INSERT INTO market_yearly_stats (market_id, year, rental_vacancy, rent_burden)
            VALUES (?, ?, ?, ?)
            """,
            history,
        )

    return {
        "source": "census_acs1_history",
        "regionsEvaluated": len(rows_by_year),
        "marketsPromoted": len({market_id for market_id, *_ in history}),
        "marketIds": sorted({market_id for market_id, *_ in history}),
        "skipped": [],
    }


def promote_population_estimates() -> dict[str, Any]:
    with database_connection(pipeline=True) as connection:
        rows = connection.execute(
            """
            SELECT region_id, metric, region_name, state, observed_at, value,
                   loaded_at
            FROM source_observations
            WHERE source = 'census_pep' AND metric = 'population'
            """
        ).fetchall()
        markets = connection.execute("SELECT * FROM markets").fetchall()
        grouped = latest_place_metrics(rows)
        promoted: list[str] = []

        for market in markets:
            metrics = grouped.get(place_match_key(market["city"], market["state"]))

            if not metrics or "population" not in metrics:
                continue

            observed_at, population, loaded_at = metrics["population"]
            connection.execute(
                "UPDATE markets SET population = ? WHERE id = ?",
                (round(population), market["id"]),
            )
            upsert_metric_provenance(
                connection,
                market["id"],
                "population",
                "U.S. Census Population Estimates",
                observed_at,
                loaded_at,
                f"Resident population on July 1, {observed_at[:4]} "
                f"(Vintage {observed_at[:4]} city and town estimates).",
            )
            promoted.append(market["id"])

    return {
        "source": "census_pep",
        "regionsEvaluated": len(grouped),
        "marketsPromoted": len(promoted),
        "marketIds": promoted,
        "skipped": [],
    }


def promote_hud_observations() -> dict[str, Any]:
    with database_connection(pipeline=True) as connection:
        rows = connection.execute(
            """
            SELECT market_zips.market_id, source_observations.observed_at,
                   source_observations.value
            FROM source_observations
            JOIN market_zips
              ON market_zips.zip_code = source_observations.region_id
            WHERE source_observations.source = 'hud_fmr'
              AND source_observations.metric = 'fair_market_rent_2br'
            ORDER BY source_observations.observed_at
            """
        ).fetchall()
        grouped: dict[str, dict[str, list[float]]] = {}

        for row in rows:
            market_series = grouped.setdefault(row["market_id"], {})
            values = market_series.setdefault(row["observed_at"][:7], [])
            values.append(float(row["value"]))

        promoted: list[str] = []

        for market_id, grouped_series in grouped.items():
            series = {
                month: sum(values) / len(values)
                for month, values in grouped_series.items()
            }
            latest_month = max(series, key=month_index)
            latest_rent = round(series[latest_month])
            market = connection.execute(
                "SELECT * FROM markets WHERE id = ?",
                (market_id,),
            ).fetchone()

            if market is None:
                continue

            rent_growth = calculate_year_over_year_growth(
                series,
                latest_month,
                float(market["rent_growth_yoy"]),
            )
            rent_to_price = round(
                (latest_rent * 12 / float(market["typical_home_value"])) * 100,
                2,
            )
            connection.execute(
                """
                UPDATE markets
                SET typical_rent = ?, rent_growth_yoy = ?, rent_to_price_ratio = ?
                WHERE id = ?
                """,
                (latest_rent, rent_growth, rent_to_price, market_id),
            )
            update_latest_trend_metric(connection, market_id, "rent", latest_rent)
            promoted.append(market_id)

    return {
        "source": "hud_fmr",
        "regionsEvaluated": len(grouped),
        "marketsPromoted": len(promoted),
        "marketIds": promoted,
        "skipped": [],
    }


def promote_source_observations() -> dict[str, Any]:
    results = [
        promote_zillow_observations(),
        promote_census_observations("census_acs"),
        # After the 5-year survey, so cities with 1-year data get its figures.
        promote_census_observations("census_acs1"),
        promote_acs1_history(),
        # After ACS, so the more current population estimate wins.
        promote_population_estimates(),
        promote_hud_observations(),
    ]

    return {
        "marketsPromoted": sorted(
            {
                market_id
                for result in results
                for market_id in result["marketIds"]
            }
        ),
        "sources": results,
    }


def update_latest_trend_metric(
    connection: Connection,
    market_id: str,
    column: str,
    value: float | int,
) -> None:
    allowed_columns = {"rent", "rent_burden", "vacancy_rate"}

    if column not in allowed_columns:
        raise ValueError(f"Unsupported trend metric: {column}")

    connection.execute(
        f"""
        UPDATE market_trends
        SET {column} = ?
        WHERE market_id = ?
          AND sort_order = (
              SELECT MAX(sort_order) FROM market_trends WHERE market_id = ?
          )
        """,
        (value, market_id, market_id),
    )


def calculate_year_over_year_growth(
    series: dict[str, float],
    latest_month: str,
    fallback: float,
) -> float:
    latest_index = month_index(latest_month)
    target_index = latest_index - 12
    prior_months = [
        month for month in series if month_index(month) <= target_index
    ]

    if not prior_months:
        return fallback

    prior_month = max(prior_months, key=month_index)
    prior_value = series[prior_month]

    if prior_value == 0:
        return fallback

    return round(((series[latest_month] / prior_value) - 1) * 100, 2)


def month_index(value: str) -> int:
    year, month = value[:7].split("-")
    return int(year) * 12 + int(month)


def format_month(value: str) -> str:
    return datetime.strptime(value[:7], "%Y-%m").strftime("%b %Y")


def parse_display_month(value: str | None) -> str | None:
    if not value:
        return None

    try:
        return datetime.strptime(value, "%b %Y").date().isoformat()
    except ValueError:
        try:
            return datetime.fromisoformat(value).date().isoformat()
        except ValueError:
            return None


def search_text(value: str) -> str:
    """Lowercase text for search, treating "St." and "Saint" as the same word."""
    text = normalize(value)
    text = re.sub(r"\bst\.?\s+", "saint ", text)
    text = re.sub(r"\bste\.?\s+", "sainte ", text)
    text = re.sub(r"[.'\u2019]", "", text)
    # "Austin, TX" matches "Austin TX": commas are just separators.
    text = text.replace(",", " ")
    return re.sub(r"\s+", " ", text).strip()


def search_markets(
    query: str,
    limit: int | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    normalized_query = search_text(query)
    all_markets = fetch_all_markets()

    if normalized_query:
        matched_markets = [
            attach_search_metadata(market, normalized_query)
            for market in all_markets
        ]
        matched_markets = [
            market for market in matched_markets if market["search"]["score"] > 0
        ]
        matched_markets.sort(
            key=lambda market: (
                -market["search"]["score"],
                -market["population"],
                market["city"],
            ),
        )
    else:
        matched_markets = [
            {
                **market,
                "search": {
                    "matchedFields": [],
                    "primaryMatch": f"{market['city']}, {market['state']}",
                    "score": 0,
                },
            }
            for market in all_markets
        ]

    total_matches = len(matched_markets)
    limited_markets = matched_markets[:limit] if limit else matched_markets
    matched_fields = sorted(
        {
            field
            for market in matched_markets
            for field in market["search"]["matchedFields"]
        }
    )

    metadata = {
        "query": query,
        "count": len(limited_markets),
        "totalMatches": total_matches,
        "totalMarkets": len(all_markets),
        "limit": limit,
        "hasMore": bool(limit and total_matches > limit),
        "matchedFields": matched_fields,
        "suggestions": [
            {
                "marketId": market["id"],
                "label": f"{market['city']}, {market['state']}",
                "matchedFields": market["search"]["matchedFields"],
                "score": market["search"]["score"],
            }
            for market in matched_markets[:4]
        ],
        "availableFilters": {
            "regionTypes": sorted({market["geo"]["feature"]["properties"]["regionType"] for market in all_markets}),
            "metricLayers": MARKET_LAYER_KEYS,
        },
    }

    return limited_markets, metadata


def serialize_markets(connection: Connection, rows: list[Row]) -> list[dict[str, Any]]:
    """Serialize market rows with their ZIPs, trends, and sources.

    Related rows are loaded with one query per table for all markets at once,
    instead of three queries per market: against a hosted database each query
    is a network round trip.
    """
    if not rows:
        return []

    ids = [row["id"] for row in rows]
    placeholders = ", ".join("?" for _ in ids)
    zips: dict[str, list[Row]] = {market_id: [] for market_id in ids}
    trends: dict[str, list[Row]] = {market_id: [] for market_id in ids}
    provenance: dict[str, list[Row]] = {market_id: [] for market_id in ids}
    yearly: dict[str, list[Row]] = {market_id: [] for market_id in ids}

    for target, sql in (
        (zips, f"""
            SELECT market_id, zip_code FROM market_zips
            WHERE market_id IN ({placeholders})
            ORDER BY market_id, sort_order ASC
        """),
        (trends, f"""
            SELECT market_id, month, home_value, rent, rent_burden, vacancy_rate
            FROM market_trends
            WHERE market_id IN ({placeholders})
            ORDER BY market_id, sort_order ASC
        """),
        (provenance, f"""
            SELECT market_id, metric_key, source, observed_at, methodology
            FROM market_metric_sources
            WHERE market_id IN ({placeholders})
        """),
        (yearly, f"""
            SELECT market_id, year, rental_vacancy, rent_burden
            FROM market_yearly_stats
            WHERE market_id IN ({placeholders})
            ORDER BY market_id, year
        """),
    ):
        for related in connection.execute(sql, ids).fetchall():
            target[related["market_id"]].append(related)

    return [
        {
            **serialize_market_row(
                row, zips[row["id"]], trends[row["id"]], provenance[row["id"]]
            ),
            # Yearly Census ACS 1-year figures; years without a survey are absent.
            "yearly": [
                {
                    "year": entry["year"],
                    "rentalVacancy": entry["rental_vacancy"],
                    "rentBurden": entry["rent_burden"],
                }
                for entry in yearly[row["id"]]
            ],
        }
        for row in rows
    ]


def serialize_market_row(
    row: Row,
    zip_rows: list[Row],
    trend_rows: list[Row],
    provenance_rows: list[Row],
) -> dict[str, Any]:
    return {
        "id": row["id"],
        "city": row["city"],
        "state": row["state"],
        "metro": row["metro"],
        "county": row["county"],
        "zipSamples": [zip_row["zip_code"] for zip_row in zip_rows],
        "population": row["population"],
        "overview": row["overview"],
        "geo": {
            "center": {
                "latitude": row["latitude"],
                "longitude": row["longitude"],
            },
            "bounds": {
                "north": row["bound_north"],
                "south": row["bound_south"],
                "east": row["bound_east"],
                "west": row["bound_west"],
            },
            "feature": {
                "type": "Feature",
                "properties": {
                    "marketId": row["id"],
                    "label": f"{row['city']}, {row['state']}",
                    "regionType": row["region_type"],
                },
                "geometry": {
                    "type": "Point",
                    "coordinates": [row["longitude"], row["latitude"]],
                },
            },
        },
        "metrics": {
            "typicalHomeValue": row["typical_home_value"],
            "typicalRent": row["typical_rent"],
            "homeGrowthYoY": row["home_growth_yoy"],
            "rentGrowthYoY": row["rent_growth_yoy"],
            "vacancyRate": row["vacancy_rate"],
            "rentBurden": row["rent_burden"],
            "rentToPriceRatio": row["rent_to_price_ratio"],
        },
        "marketSpeed": {
            "metro": metro_short_name(row["metro"], row["state"]),
            "daysToPending": row["days_to_pending"],
            "priceCutShare": row["price_cut_share"],
            "saleToListRatio": row["sale_to_list_ratio"],
        },
        # Annual property tax as a percent of home value.
        "propertyTaxRate": row["property_tax_rate"],
        # Average 3-month forecast miss for this market, from backtest.py.
        "forecastAccuracy": {
            "homeValueMape3m": row["forecast_home_mape"],
            "rentMape3m": row["forecast_rent_mape"],
        },
        "dataWarnings": json.loads(row["data_warnings"] or "[]"),
        "dataCoverage": {
            "vacancyRate": bool(row["has_vacancy_data"]),
            "rentBurden": bool(row["has_rent_burden_data"]),
            "marketSpeed": bool(row["has_market_speed_data"]),
            "propertyTax": bool(row["has_property_tax_data"]),
        },
        "provenance": {
            provenance_row["metric_key"]: {
                "source": provenance_row["source"],
                "observedAt": provenance_row["observed_at"],
                "methodology": provenance_row["methodology"],
            }
            for provenance_row in provenance_rows
        },
        "trend": [
            {
                "month": trend_row["month"],
                "homeValue": trend_row["home_value"],
                "rent": trend_row["rent"],
                "rentBurden": trend_row["rent_burden"],
                "vacancyRate": trend_row["vacancy_rate"],
            }
            for trend_row in trend_rows
        ],
    }


def attach_search_metadata(
    market: dict[str, Any],
    normalized_query: str,
) -> dict[str, Any]:
    candidates = {
        "city": [market["city"]],
        "state": [market["state"]],
        "metro": [market["metro"]],
        "county": [market["county"]],
        "zipSamples": market["zipSamples"],
        "cityState": [f"{market['city']} {market['state']}"],
    }
    weights = {
        "city": 90,
        "state": 20,
        "metro": 55,
        "county": 45,
        "zipSamples": 70,
        "cityState": 80,
    }
    matched_fields: list[str] = []
    score = 0

    for field, values in candidates.items():
        if any(normalized_query in search_text(value) for value in values):
            matched_fields.append(field)
            score += weights[field]

        if any(normalized_query == search_text(value) for value in values):
            score += 25

    primary_match = f"{market['city']}, {market['state']}"

    return {
        **market,
        "search": {
            "matchedFields": matched_fields,
            "primaryMatch": primary_match,
            "score": score,
        },
    }


def normalize(value: str) -> str:
    return value.strip().lower()
