from __future__ import annotations

import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator
from uuid import uuid4

from ingestion.models import SourceObservation


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "propsight.db"
DB_PATH = Path(os.environ.get("PROPSIGHT_DB_PATH", DEFAULT_DB_PATH))

MARKET_LAYER_KEYS = [
    "rentToPriceRatio",
    "rentGrowthYoY",
    "vacancyRate",
    "affordabilityIndex",
]

MARKET_METRIC_KEYS = {
    "typicalHomeValue": "typical_home_value",
    "typicalRent": "typical_rent",
    "homeGrowthYoY": "home_growth_yoy",
    "rentGrowthYoY": "rent_growth_yoy",
    "vacancyRate": "vacancy_rate",
    "affordabilityIndex": "affordability_index",
    "rentToPriceRatio": "rent_to_price_ratio",
    "population": "population",
}

LEGACY_METHODOLOGY = {
    "typicalHomeValue": "Initial curated market baseline; replace with the next Zillow Research refresh.",
    "typicalRent": "Initial curated market baseline; replace with the next Zillow Research or HUD refresh.",
    "homeGrowthYoY": "Year-over-year change from the initial curated market baseline.",
    "rentGrowthYoY": "Year-over-year change from the initial curated market baseline.",
    "vacancyRate": "Initial curated vacancy baseline; replace with Census ACS housing-unit data.",
    "affordabilityIndex": "Initial curated affordability baseline; replace with Census ACS income and rent data.",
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
    affordability_index REAL NOT NULL,
    rent_to_price_ratio REAL NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    bound_north REAL NOT NULL,
    bound_south REAL NOT NULL,
    bound_east REAL NOT NULL,
    bound_west REAL NOT NULL,
    region_type TEXT NOT NULL DEFAULT 'city',
    has_vacancy_data INTEGER NOT NULL DEFAULT 1,
    has_affordability_data INTEGER NOT NULL DEFAULT 1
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
    affordability REAL NOT NULL,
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
"""


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


@contextmanager
def database_connection() -> Iterator[sqlite3.Connection]:
    connection = get_connection()

    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_database() -> None:
    with database_connection() as connection:
        connection.executescript(SCHEMA)
        ensure_column(
            connection,
            "markets",
            "has_vacancy_data",
            "INTEGER NOT NULL DEFAULT 1",
        )
        ensure_column(
            connection,
            "markets",
            "has_affordability_data",
            "INTEGER NOT NULL DEFAULT 1",
        )
        backfill_legacy_provenance(connection)


def ensure_column(
    connection: sqlite3.Connection,
    table: str,
    column: str,
    definition: str,
) -> None:
    columns = {
        row["name"]
        for row in connection.execute(f"PRAGMA table_info({table})").fetchall()
    }

    if column not in columns:
        connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def upsert_metric_provenance(
    connection: sqlite3.Connection,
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


def backfill_legacy_provenance(connection: sqlite3.Connection) -> None:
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

        if market["has_affordability_data"]:
            available_metrics.append("affordabilityIndex")

        for metric_key in available_metrics:
            connection.execute(
                """
                INSERT OR IGNORE INTO market_metric_sources (
                    market_id, metric_key, source, observed_at, loaded_at,
                    methodology, derived_from
                ) VALUES (?, ?, ?, ?, ?, ?, '[]')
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
    except sqlite3.IntegrityError:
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
            WHERE email = ? COLLATE NOCASE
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


def serialize_user(row: sqlite3.Row) -> dict[str, str]:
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
                    rent_growth_yoy, vacancy_rate, affordability_index,
                    rent_to_price_ratio, latitude, longitude, bound_north,
                    bound_south, bound_east, bound_west, region_type
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                    metrics["vacancyRate"],
                    metrics["affordabilityIndex"],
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
                    affordability, vacancy_rate
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        market["id"],
                        index,
                        trend_point["month"],
                        trend_point["homeValue"],
                        trend_point["rent"],
                        trend_point["affordability"],
                        trend_point["vacancyRate"],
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
                    rent_growth_yoy, vacancy_rate, affordability_index,
                    rent_to_price_ratio, latitude, longitude, bound_north,
                    bound_south, bound_east, bound_west, region_type,
                    has_vacancy_data, has_affordability_data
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
                    affordability, vacancy_rate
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
    connection: sqlite3.Connection,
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

        return serialize_market(connection, row)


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

        markets = [serialize_market(connection, row) for row in rows]

    return sorted(markets, key=lambda market: requested_order[market["id"]])


def fetch_all_markets() -> list[dict[str, Any]]:
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT * FROM markets ORDER BY city ASC",
        ).fetchall()

        return [serialize_market(connection, row) for row in rows]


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

        return [serialize_market(connection, row) for row in rows]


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
            INSERT OR IGNORE INTO saved_markets (user_id, market_id)
            VALUES (?, ?)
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
    }


def promote_zillow_observations() -> dict[str, Any]:
    metric_aliases = {
        "zhvi": "home_value",
        "home_value": "home_value",
        "zori": "rent",
        "rent": "rent",
    }

    with database_connection() as connection:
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
            (normalize(row["city"]), normalize(row["state"])): row
            for row in market_rows
        }
        grouped: dict[tuple[str, str], dict[str, Any]] = {}

        for row in rows:
            canonical_metric = metric_aliases.get(normalize(row["metric"]))

            if canonical_metric is None:
                continue

            key = (normalize(row["region_name"]), normalize(row["state"]))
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
                    affordability, vacancy_rate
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
                        float(market["affordability_index"]),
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


def promote_census_observations() -> dict[str, Any]:
    with database_connection() as connection:
        rows = connection.execute(
            """
            SELECT metric, region_name, state, observed_at, value
            FROM source_observations
            WHERE source = 'census_acs'
            ORDER BY observed_at
            """
        ).fetchall()
        markets = connection.execute("SELECT * FROM markets").fetchall()
        market_lookup = {
            (normalize(row["city"]), normalize(row["state"])): row
            for row in markets
        }
        grouped: dict[tuple[str, str], dict[str, tuple[str, float]]] = {}

        for row in rows:
            key = (normalize(row["region_name"]), normalize(row["state"]))
            region = grouped.setdefault(key, {})
            current = region.get(row["metric"])

            if current is None or row["observed_at"] > current[0]:
                region[row["metric"]] = (row["observed_at"], float(row["value"]))

        promoted: list[str] = []
        skipped: list[dict[str, str]] = []

        for key, metrics in grouped.items():
            market = market_lookup.get(key)

            if market is None:
                skipped.append(
                    {
                        "region": f"{key[0]}, {key[1].upper()}",
                        "reason": "No matching geocoded market exists in the catalog.",
                    }
                )
                continue

            updates: dict[str, float | int] = {}
            population = latest_metric_value(metrics, "population")
            total_units = latest_metric_value(metrics, "totalHousingUnits")
            occupied_units = latest_metric_value(metrics, "occupiedHousingUnits")
            income = latest_metric_value(metrics, "medianHouseholdIncome")
            gross_rent = latest_metric_value(metrics, "medianGrossRent")

            if population is not None:
                updates["population"] = round(population)

            if total_units and occupied_units is not None:
                vacancy_rate = max(
                    0.0,
                    min(100.0, ((total_units - occupied_units) / total_units) * 100),
                )
                updates["vacancy_rate"] = round(vacancy_rate, 2)
                updates["has_vacancy_data"] = 1

            if income and gross_rent:
                annual_rent_share = (gross_rent * 12 / income) * 100

                if annual_rent_share > 0:
                    updates["affordability_index"] = round(
                        min(100.0, (30 / annual_rent_share) * 100),
                        2,
                    )
                    updates["has_affordability_data"] = 1

            if not updates:
                continue

            assignments = ", ".join(f"{column} = ?" for column in updates)
            connection.execute(
                f"UPDATE markets SET {assignments} WHERE id = ?",
                [*updates.values(), market["id"]],
            )

            if "vacancy_rate" in updates:
                update_latest_trend_metric(
                    connection,
                    market["id"],
                    "vacancy_rate",
                    float(updates["vacancy_rate"]),
                )

            if "affordability_index" in updates:
                update_latest_trend_metric(
                    connection,
                    market["id"],
                    "affordability",
                    float(updates["affordability_index"]),
                )

            promoted.append(market["id"])

    return {
        "source": "census_acs",
        "regionsEvaluated": len(grouped),
        "marketsPromoted": len(promoted),
        "marketIds": promoted,
        "skipped": skipped,
    }


def promote_hud_observations() -> dict[str, Any]:
    with database_connection() as connection:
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
        promote_census_observations(),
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


def latest_metric_value(
    metrics: dict[str, tuple[str, float]],
    metric: str,
) -> float | None:
    value = metrics.get(metric)
    return value[1] if value else None


def update_latest_trend_metric(
    connection: sqlite3.Connection,
    market_id: str,
    column: str,
    value: float | int,
) -> None:
    allowed_columns = {"rent", "affordability", "vacancy_rate"}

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


def search_markets(
    query: str,
    limit: int | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    normalized_query = normalize(query)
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
            key=lambda market: (-market["search"]["score"], market["city"]),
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


def serialize_market(
    connection: sqlite3.Connection,
    row: sqlite3.Row,
) -> dict[str, Any]:
    zip_rows = connection.execute(
        """
        SELECT zip_code FROM market_zips
        WHERE market_id = ?
        ORDER BY sort_order ASC
        """,
        (row["id"],),
    ).fetchall()
    trend_rows = connection.execute(
        """
        SELECT month, home_value, rent, affordability, vacancy_rate
        FROM market_trends
        WHERE market_id = ?
        ORDER BY sort_order ASC
        """,
        (row["id"],),
    ).fetchall()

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
            "affordabilityIndex": row["affordability_index"],
            "rentToPriceRatio": row["rent_to_price_ratio"],
        },
        "dataCoverage": {
            "vacancyRate": bool(row["has_vacancy_data"]),
            "affordabilityIndex": bool(row["has_affordability_data"]),
        },
        "trend": [
            {
                "month": trend_row["month"],
                "homeValue": trend_row["home_value"],
                "rent": trend_row["rent"],
                "affordability": trend_row["affordability"],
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
        if any(normalized_query in normalize(value) for value in values):
            matched_fields.append(field)
            score += weights[field]

        if any(normalized_query == normalize(value) for value in values):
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
