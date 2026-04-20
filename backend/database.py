from __future__ import annotations

import os
import sqlite3
from pathlib import Path
from typing import Any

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

SCHEMA = """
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
    region_type TEXT NOT NULL DEFAULT 'city'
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
"""


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database() -> None:
    with get_connection() as connection:
        connection.executescript(SCHEMA)


def market_count() -> int:
    with get_connection() as connection:
        row = connection.execute("SELECT COUNT(*) AS count FROM markets").fetchone()
        return int(row["count"] if row else 0)


def seed_database(markets: list[dict[str, Any]]) -> None:
    initialize_database()

    with get_connection() as connection:
        connection.execute("DELETE FROM market_trends")
        connection.execute("DELETE FROM market_zips")
        connection.execute("DELETE FROM markets")

        for market in markets:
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


def ensure_seeded(markets: list[dict[str, Any]]) -> None:
    initialize_database()

    if market_count() == 0:
        seed_database(markets)


def fetch_market(market_id: str) -> dict[str, Any] | None:
    with get_connection() as connection:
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

    with get_connection() as connection:
        placeholders = ", ".join("?" for _ in market_ids)
        rows = connection.execute(
            f"SELECT * FROM markets WHERE id IN ({placeholders})",
            market_ids,
        ).fetchall()

        markets = [serialize_market(connection, row) for row in rows]

    return sorted(markets, key=lambda market: requested_order[market["id"]])


def fetch_all_markets() -> list[dict[str, Any]]:
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT * FROM markets ORDER BY city ASC",
        ).fetchall()

        return [serialize_market(connection, row) for row in rows]


def fetch_saved_markets(user_id: str) -> list[dict[str, Any]]:
    with get_connection() as connection:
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
    with get_connection() as connection:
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

    with get_connection() as connection:
        connection.execute(
            """
            INSERT OR IGNORE INTO saved_markets (user_id, market_id)
            VALUES (?, ?)
            """,
            (user_id, market_id),
        )

    return True


def delete_saved_market_for_user(user_id: str, market_id: str) -> None:
    with get_connection() as connection:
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

    with get_connection() as connection:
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


def summarize_source_observations() -> list[dict[str, Any]]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT
                source,
                metric,
                COUNT(*) AS observations,
                COUNT(DISTINCT region_id) AS regions,
                MIN(observed_at) AS firstDate,
                MAX(observed_at) AS lastDate
            FROM source_observations
            GROUP BY source, metric
            ORDER BY source, metric
            """
        ).fetchall()

    return [dict(row) for row in rows]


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
