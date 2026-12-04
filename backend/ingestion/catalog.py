# File: backend/ingestion/catalog.py
# Author: Asifur Rahman
# Purpose: Builds catalog markets from Zillow city files, Census place geography and population.

from __future__ import annotations

import csv
import math
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from ingestion.names import census_city_name, place_match_key
from ingestion.zillow import DATE_COLUMN_PATTERN, parse_number


def build_catalog_markets(
    zhvi_path: Path,
    zori_path: Path,
    gazetteer_path: Path,
    population_path: Path,
    limit: int | None = 25,
    min_population: int = 0,
) -> list[dict[str, Any]]:
    """Build markets for cities with current Zillow home values and rents.

    A city qualifies when it also has Census coordinates and a population
    estimate of at least ``min_population``. Results are ordered by Zillow's
    size rank, largest first, and capped at ``limit`` when it is set.
    """
    # Index the rent file, Census places and populations up front, then
    # stream the home value file and join each row on a normalised
    # (city, state) key.
    zori_rows = read_zillow_rows(zori_path)
    gazetteer = read_gazetteer(gazetteer_path)
    population = read_population(population_path)
    candidates: list[tuple[int, dict[str, Any]]] = []
    seen_ids: set[str] = set()

    with zhvi_path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)

        for row in reader:
            city = row.get("RegionName", "").strip()
            state = (row.get("StateName") or row.get("State") or "").strip()
            key = place_match_key(city, state)
            zori_row = zori_rows.get(key)
            # Same-named places in one state (a city and a village): take the
            # most populous, which is the one Zillow tracks as a market.
            place = max(
                (
                    item
                    for item in gazetteer.get(key, [])
                    if item["GEOID"] in population
                ),
                key=lambda item: population[item["GEOID"]],
                default=None,
            )

            # Skip cities missing any one source: no rent series, no Census
            # coordinates or no population estimate.
            if not city or not state or zori_row is None or place is None:
                continue

            if population[place["GEOID"]] < min_population:
                continue

            market = build_market(row, zori_row, place, population[place["GEOID"]])

            # Two Zillow rows can slug to the same id; keep the first.
            if market is None or market["id"] in seen_ids:
                continue

            seen_ids.add(market["id"])
            candidates.append((parse_rank(row.get("SizeRank")), market))

    candidates.sort(key=lambda item: item[0])
    markets = [market for _, market in candidates]
    return markets if limit is None else markets[:limit]


def read_zillow_rows(path: Path) -> dict[tuple[str, str], dict[str, str]]:
    """Index a Zillow city CSV by place_match_key(city, state)."""
    rows: dict[tuple[str, str], dict[str, str]] = {}

    with path.open(newline="", encoding="utf-8-sig") as file:
        for row in csv.DictReader(file):
            city = row.get("RegionName", "").strip()
            state = (row.get("StateName") or row.get("State") or "").strip()

            if city and state:
                rows[place_match_key(city, state)] = row

    return rows


def read_gazetteer(path: Path) -> dict[tuple[str, str], list[dict[str, str]]]:
    """Index Census Gazetteer places (pipe-delimited) by match key."""
    # A list per key, because one state can have several places with the
    # same name; build_catalog_markets picks between them.
    places: dict[tuple[str, str], list[dict[str, str]]] = {}

    with path.open(newline="", encoding="utf-8-sig") as file:
        for row in csv.DictReader(file, delimiter="|"):
            key = place_match_key(census_city_name(row["NAME"]), row["USPS"])
            places.setdefault(key, []).append(row)

    return places


def read_population(path: Path) -> dict[str, int]:
    """Latest population estimate per place GEOID (state + place FIPS)."""
    populations: dict[str, int] = {}

    # The Census estimates file is Latin-1, not UTF-8 (accented place names).
    with path.open(newline="", encoding="latin-1") as file:
        reader = csv.DictReader(file)
        # Pick the newest POPESTIMATEyyyy column, so a new vintage needs no
        # code change. The names compare correctly as strings.
        latest = max(
            (column for column in reader.fieldnames or [] if column.startswith("POPESTIMATE2")),
            default="POPESTIMATE2025",
        )

        for row in reader:
            # Summary level 162 is an incorporated place; skip the state and
            # other summary-level rows in the same file.
            if row.get("SUMLEV") != "162":
                continue

            geoid = f"{row['STATE']}{row['PLACE']}"
            populations[geoid] = int(row.get(latest) or 0)

    return populations


def build_market(
    zhvi_row: dict[str, str],
    zori_row: dict[str, str],
    place: dict[str, str],
    population: int,
) -> dict[str, Any] | None:
    """Assemble one market record, or None if Zillow has no usable figures."""
    # Only months where both home value and rent exist are used, so the
    # latest figures and the 12-month trend line up.
    home_series = extract_series(zhvi_row)
    rent_series = extract_series(zori_row)
    common_months = sorted(set(home_series) & set(rent_series))

    if not common_months:
        return None

    trend_months = common_months[-12:]
    latest_month = trend_months[-1]
    home_value = round(home_series[latest_month])
    rent = round(rent_series[latest_month])

    if home_value <= 0 or rent <= 0:
        return None

    city = zhvi_row["RegionName"].strip()
    state = (zhvi_row.get("StateName") or zhvi_row.get("State") or "").strip()
    latitude = float(place["INTPTLAT"])
    longitude = float(place["INTPTLONG"])
    # Approximate map bounds: treat the city's land area as a circle, widen
    # it by 1.5x and clamp the radius to 5-35 miles. One degree of latitude
    # is about 69 miles; a degree of longitude shrinks by cos(latitude).
    area = max(float(place.get("ALAND_SQMI") or 0), 1)
    radius_miles = max(5.0, min(35.0, math.sqrt(area / math.pi) * 1.5))
    latitude_delta = radius_miles / 69
    longitude_delta = radius_miles / max(20, 69 * math.cos(math.radians(latitude)))
    market_id = slugify(f"{city}-{state}")

    return {
        "id": market_id,
        "city": city,
        "state": state,
        "metro": zhvi_row.get("Metro", "").strip() or f"{city} area",
        "county": zhvi_row.get("CountyName", "").strip() or "County unavailable",
        "population": population,
        "overview": (
            f"{city} combines current Zillow home-value and observed-rent trends "
            "with official Census geography and population estimates."
        ),
        "geo": {
            "center": {"latitude": latitude, "longitude": longitude},
            "bounds": {
                "north": latitude + latitude_delta,
                "south": latitude - latitude_delta,
                "east": longitude + longitude_delta,
                "west": longitude - longitude_delta,
            },
        },
        "provenance": {
            "population": {
                "source": "U.S. Census Population Estimates",
                "observedAt": "2025-07-01",
                "methodology": (
                    "Resident population on July 1, 2025 "
                    "(Vintage 2025 city and town estimates)."
                ),
            },
        },
        "metrics": {
            "typicalHomeValue": home_value,
            "typicalRent": rent,
            "homeGrowthYoY": calculate_growth(home_series, latest_month),
            "rentGrowthYoY": calculate_growth(rent_series, latest_month),
            # Annual rent as a percent of home value (rent is monthly).
            "rentToPriceRatio": round((rent * 12 / home_value) * 100, 2),
        },
        "trend": [
            {
                "month": datetime.strptime(month, "%Y-%m").strftime("%b %Y"),
                "homeValue": round(home_series[month]),
                "rent": round(rent_series[month]),
            }
            for month in trend_months
        ],
    }


def extract_series(row: dict[str, str]) -> dict[str, float]:
    """Map "YYYY-MM" to value for every non-empty date column in a row."""
    return {
        column[:7]: value
        for column, raw_value in row.items()
        if DATE_COLUMN_PATTERN.match(column)
        if (value := parse_number(raw_value)) is not None
    }


def calculate_growth(series: dict[str, float], latest_month: str) -> float:
    """Year-over-year change in percent (4.1 means +4.1%)."""
    # Falls back to 0 when the same month a year earlier is missing.
    year, month = (int(value) for value in latest_month.split("-"))
    prior_month = f"{year - 1:04d}-{month:02d}"
    prior_value = series.get(prior_month)

    if not prior_value:
        return 0

    return round(((series[latest_month] / prior_value) - 1) * 100, 2)


def slugify(value: str) -> str:
    """Turn "St. Louis-MO" into "st-louis-mo" for use as a market id."""
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def parse_rank(value: str | None) -> int:
    """Zillow SizeRank as an int; a missing or bad rank sorts last."""
    try:
        return int(value or 999999)
    except ValueError:
        return 999999
