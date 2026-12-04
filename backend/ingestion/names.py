# File: backend/ingestion/names.py
# Author: Asifur Rahman
# Purpose: Matches the same city across Zillow and Census naming differences.

"""Match the same city across Zillow and Census, which spell names differently.

Examples of pairs that must match:
    Census "Nashville-Davidson metropolitan government (balance)"  Zillow "Nashville"
    Census "Louisville/Jefferson County metro government"          Zillow "Louisville"
    Census "St. Paul city"                                         Zillow "Saint Paul"
    Census "Boise City city"                                       Zillow "Boise"
    Census "San Buenaventura (Ventura) city"                       Zillow "Ventura"
    Census "Urban Honolulu CDP"                                    Zillow "Honolulu"

Both sides go through ``place_match_key``, so a city matches when the two
keys are equal. Display names are never changed by this.
"""

from __future__ import annotations

import re

# Census appends the place type to every name ("Oklahoma City city").
CENSUS_PLACE_TYPE = re.compile(
    r"\s+(city and borough|city|town|village|borough|municipality|CDP)$",
    flags=re.IGNORECASE,
)

# Consolidated city-county governments; their Census names join the city and
# county with "-" or "/" (for example "Macon-Bibb County").
CONSOLIDATED_SUFFIX = re.compile(
    r"\s+(metropolitan government|metro government|consolidated government|"
    r"unified government|urban county)$",
    flags=re.IGNORECASE,
)

# Names that differ in a way no general rule covers. Keys are already normalized.
ALIASES = {
    ("urban honolulu", "hi"): "honolulu",
    ("boise city", "id"): "boise",
}


def census_city_name(census_name: str) -> str:
    """Display name for a raw Census place name: "Phoenix city, Arizona" -> "Phoenix"."""
    city = census_name.split(",", maxsplit=1)[0].strip()
    city = re.sub(r"\s*\(balance\)$", "", city, flags=re.IGNORECASE)
    return CENSUS_PLACE_TYPE.sub("", city).strip()


def place_match_key(name: str, state: str) -> tuple[str, str]:
    """Comparable key for a city name with its place type already removed.

    Pass Zillow names as they are, and Census names through
    ``census_city_name`` first.
    """
    city = name.split(",", maxsplit=1)[0].strip()
    city = re.sub(r"\s*\(balance\)$", "", city, flags=re.IGNORECASE)

    # "San Buenaventura (Ventura)" is known by the name in parentheses.
    alias = re.search(r"\(([^)]+)\)$", city)

    if alias:
        city = alias.group(1)

    consolidated = bool(CONSOLIDATED_SUFFIX.search(city))
    city = CONSOLIDATED_SUFFIX.sub("", city)

    if consolidated or city.lower().endswith(" county") or "/" in city:
        city = re.split(r"[-/]", city, maxsplit=1)[0]

    key = city.lower()
    key = re.sub(r"\bst\.?\s+", "saint ", key)
    key = re.sub(r"\bste\.?\s+", "sainte ", key)
    key = re.sub(r"[.'’]", "", key)
    key = re.sub(r"\s+", " ", key).strip()
    state_key = state.strip().lower()

    return (ALIASES.get((key, state_key), key), state_key)


def metro_short_name(metro: str, state: str) -> str:
    """Zillow's short metro name for an official metro (CBSA) title.

    "New York-Newark-Jersey City, NY-NJ-PA" -> "New York, NY"
    "Nashville-Davidson--Murfreesboro--Franklin, TN" -> "Nashville, TN"
    A title without states (older seed data, "Phoenix-Mesa-Chandler") uses
    the market's own state.
    """
    title, _, states = metro.partition(",")
    principal_city = re.split(r"--|-|/", title.strip(), maxsplit=1)[0].strip()
    principal_state = states.strip().split("-")[0].strip() if states.strip() else state
    return f"{principal_city}, {principal_state.strip()}"
