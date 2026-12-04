from __future__ import annotations

import csv
import math
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from ingestion.zillow import DATE_COLUMN_PATTERN, parse_number


PLACE_SUFFIX = re.compile(
    r"\s+(city|town|village|borough|municipality|CDP)$",
    flags=re.IGNORECASE,
)


def build_catalog_markets(
    zhvi_path: Path,
    zori_path: Path,
    gazetteer_path: Path,
    population_path: Path,
    limit: int = 25,
) -> list[dict[str, Any]]:
    zori_rows = read_zillow_rows(zori_path)
    gazetteer = read_gazetteer(gazetteer_path)
    population = read_population(population_path)
    candidates: list[tuple[int, dict[str, Any]]] = []

    with zhvi_path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)

        for row in reader:
            city = row.get("RegionName", "").strip()
            state = (row.get("StateName") or row.get("State") or "").strip()
            key = (normalize_place(city), state.lower())
            zori_row = zori_rows.get(key)
            place = next(
                (
                    item
                    for item in gazetteer.get(key, [])
                    if item["GEOID"] in population
                ),
                None,
            )

            if not city or not state or zori_row is None or place is None:
                continue

            market = build_market(row, zori_row, place, population[place["GEOID"]])

            if market is None:
                continue

            candidates.append((parse_rank(row.get("SizeRank")), market))

    candidates.sort(key=lambda item: item[0])
    return [market for _, market in candidates[:limit]]


def read_zillow_rows(path: Path) -> dict[tuple[str, str], dict[str, str]]:
    rows: dict[tuple[str, str], dict[str, str]] = {}

    with path.open(newline="", encoding="utf-8-sig") as file:
        for row in csv.DictReader(file):
            city = row.get("RegionName", "").strip()
            state = (row.get("StateName") or row.get("State") or "").strip()

            if city and state:
                rows[(normalize_place(city), state.lower())] = row

    return rows


def read_gazetteer(path: Path) -> dict[tuple[str, str], list[dict[str, str]]]:
    places: dict[tuple[str, str], list[dict[str, str]]] = {}

    with path.open(newline="", encoding="utf-8-sig") as file:
        for row in csv.DictReader(file, delimiter="|"):
            key = (normalize_place(row["NAME"]), row["USPS"].lower())
            places.setdefault(key, []).append(row)

    return places


def read_population(path: Path) -> dict[str, int]:
    populations: dict[str, int] = {}

    with path.open(newline="", encoding="latin-1") as file:
        for row in csv.DictReader(file):
            if row.get("SUMLEV") != "162":
                continue

            geoid = f"{row['STATE']}{row['PLACE']}"
            populations[geoid] = int(row.get("POPESTIMATE2025") or 0)

    return populations


def build_market(
    zhvi_row: dict[str, str],
    zori_row: dict[str, str],
    place: dict[str, str],
    population: int,
) -> dict[str, Any] | None:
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
        "metrics": {
            "typicalHomeValue": home_value,
            "typicalRent": rent,
            "homeGrowthYoY": calculate_growth(home_series, latest_month),
            "rentGrowthYoY": calculate_growth(rent_series, latest_month),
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
    return {
        column[:7]: value
        for column, raw_value in row.items()
        if DATE_COLUMN_PATTERN.match(column)
        if (value := parse_number(raw_value)) is not None
    }


def calculate_growth(series: dict[str, float], latest_month: str) -> float:
    year, month = (int(value) for value in latest_month.split("-"))
    prior_month = f"{year - 1:04d}-{month:02d}"
    prior_value = series.get(prior_month)

    if not prior_value:
        return 0

    return round(((series[latest_month] / prior_value) - 1) * 100, 2)


def normalize_place(value: str) -> str:
    return PLACE_SUFFIX.sub("", value.strip()).lower()


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def parse_rank(value: str | None) -> int:
    try:
        return int(value or 999999)
    except ValueError:
        return 999999
