# File: backend/market_seed.py
# Author: Asifur Rahman
# Purpose: The small built-in market catalog used to seed an empty database.

from __future__ import annotations

from typing import Any


MONTHS = [
    "May 2025",
    "Jun 2025",
    "Jul 2025",
    "Aug 2025",
    "Sep 2025",
    "Oct 2025",
    "Nov 2025",
    "Dec 2025",
    "Jan 2026",
    "Feb 2026",
    "Mar 2026",
    "Apr 2026",
]


def build_trend(
    home_start: int,
    home_step: int,
    rent_start: int,
    rent_step: int,
) -> list[dict[str, float | int | str]]:
    # Placeholder history only; `npm run refresh:data` replaces it with Zillow
    # data. Rental vacancy and rent burden come solely from Census ACS.
    return [
        {
            "month": month,
            "homeValue": home_start + index * home_step,
            "rent": rent_start + index * rent_step,
        }
        for index, month in enumerate(MONTHS)
    ]


def create_geo(
    market_id: str,
    label: str,
    latitude: float,
    longitude: float,
    bounds: dict[str, float],
) -> dict[str, Any]:
    return {
        "center": {
            "latitude": latitude,
            "longitude": longitude,
        },
        "bounds": bounds,
        "feature": {
            "type": "Feature",
            "properties": {
                "marketId": market_id,
                "label": label,
                "regionType": "city",
            },
            "geometry": {
                "type": "Point",
                "coordinates": [longitude, latitude],
            },
        },
    }


MARKET_SEED: list[dict[str, Any]] = [
    {
        "id": "phoenix-az",
        "city": "Phoenix",
        "state": "AZ",
        "metro": "Phoenix-Mesa-Chandler",
        "county": "Maricopa County",
        "zipSamples": ["85003", "85016", "85032"],
        "population": 1625000,
        "overview": "Phoenix is showing solid long-term price momentum with moderate rental growth.",
        "geo": create_geo(
            "phoenix-az",
            "Phoenix, AZ",
            33.4484,
            -112.074,
            {"north": 33.92, "south": 33.22, "east": -111.75, "west": -112.33},
        ),
        "metrics": {
            "typicalHomeValue": 482000,
            "typicalRent": 2290,
            "homeGrowthYoY": 6.4,
            "rentGrowthYoY": 2.8,
            "rentToPriceRatio": 5.7,
        },
        "trend": build_trend(454000, 2550, 2205, 8),
    },
    {
        "id": "tucson-az",
        "city": "Tucson",
        "state": "AZ",
        "metro": "Tucson",
        "county": "Pima County",
        "zipSamples": ["85705", "85710", "85745"],
        "population": 547000,
        "overview": "Tucson maintains a stronger rent-to-price balance than many large metros, with steadier appreciation.",
        "geo": create_geo(
            "tucson-az",
            "Tucson, AZ",
            32.2226,
            -110.9747,
            {"north": 32.47, "south": 31.99, "east": -110.71, "west": -111.25},
        ),
        "metrics": {
            "typicalHomeValue": 356000,
            "typicalRent": 1840,
            "homeGrowthYoY": 4.1,
            "rentGrowthYoY": 3.5,
            "rentToPriceRatio": 6.2,
        },
        "trend": build_trend(340000, 1380, 1770, 6),
    },
    {
        "id": "dallas-tx",
        "city": "Dallas",
        "state": "TX",
        "metro": "Dallas-Fort Worth-Arlington",
        "county": "Dallas County",
        "zipSamples": ["75201", "75214", "75248"],
        "population": 1303000,
        "overview": "Dallas remains an active investment market with healthy rental demand and balanced growth across home values and rents.",
        "geo": create_geo(
            "dallas-tx",
            "Dallas, TX",
            32.7767,
            -96.797,
            {"north": 33.02, "south": 32.55, "east": -96.52, "west": -97.02},
        ),
        "metrics": {
            "typicalHomeValue": 402000,
            "typicalRent": 2140,
            "homeGrowthYoY": 5.2,
            "rentGrowthYoY": 4.0,
            "rentToPriceRatio": 6.4,
        },
        "trend": build_trend(383000, 1730, 2060, 7),
    },
    {
        "id": "atlanta-ga",
        "city": "Atlanta",
        "state": "GA",
        "metro": "Atlanta-Sandy Springs-Roswell",
        "county": "Fulton County",
        "zipSamples": ["30303", "30318", "30342"],
        "population": 510000,
        "overview": "Atlanta shows strong renter demand and stable yield potential.",
        "geo": create_geo(
            "atlanta-ga",
            "Atlanta, GA",
            33.749,
            -84.388,
            {"north": 33.94, "south": 33.61, "east": -84.21, "west": -84.55},
        ),
        "metrics": {
            "typicalHomeValue": 418000,
            "typicalRent": 2195,
            "homeGrowthYoY": 5.6,
            "rentGrowthYoY": 4.3,
            "rentToPriceRatio": 6.3,
        },
        "trend": build_trend(397000, 1900, 2100, 8),
    },
]
