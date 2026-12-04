# File: backend/ingestion/census.py
# Author: Asifur Rahman
# Purpose: Fetches and parses U.S. Census ACS data (rental vacancy, rent-to-income, property tax) for cities.

from __future__ import annotations

import json
from urllib.parse import urlencode
from urllib.request import urlopen

from ingestion.models import SourceObservation
from ingestion.names import census_city_name


# Latest ACS 5-year release (2020-2024 estimates, published December 2025).
LATEST_ACS5_YEAR = 2024

ACS_PROFILE_VARIABLES = {
    "population": "B01003_001E",
    "medianHouseholdIncome": "B19013_001E",
    "medianGrossRent": "B25064_001E",
    "totalHousingUnits": "B25001_001E",
    "occupiedHousingUnits": "B25003_001E",
    "ownerOccupiedUnits": "B25003_002E",
    "renterOccupiedUnits": "B25003_003E",
    # Vacant units by status; used for the rental vacancy rate.
    "forRentUnits": "B25004_002E",
    "rentedNotOccupiedUnits": "B25004_003E",
    # Median gross rent as a percentage of household income (renters).
    "medianRentBurden": "B25071_001E",
    # Owner-occupied homes; their ratio is the effective property tax rate.
    "medianRealEstateTaxes": "B25103_001E",
    "medianOwnerHomeValue": "B25077_001E",
}


STATE_ABBREVIATIONS = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA",
    "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL",
    "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN",
    "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME",
    "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS",
    "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
    "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
    "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT",
    "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI",
    "56": "WY", "72": "PR",
}


def fetch_acs_place_profile(
    state_fips: str,
    place_fips: str,
    year: int = LATEST_ACS5_YEAR,
    api_key: str | None = None,
) -> dict[str, float | int | str | None]:
    params = {
        "get": f"NAME,{','.join(ACS_PROFILE_VARIABLES.values())}",
        "for": f"place:{place_fips}",
        "in": f"state:{state_fips}",
    }

    if api_key:
        params["key"] = api_key

    payload = read_census_json(acs_request_url(year, params), timeout=20)
    headers = payload[0]
    values = payload[1]
    raw = dict(zip(headers, values, strict=True))

    return {
        "name": raw.get("NAME"),
        "stateFips": state_fips.zfill(2),
        "placeFips": place_fips.zfill(5),
        "year": year,
        **{
            metric: parse_number(raw.get(variable))
            for metric, variable in ACS_PROFILE_VARIABLES.items()
        },
    }


class CensusApiError(RuntimeError):
    """The Census API refused the request (missing, invalid, or inactive key)."""


def place_city_name(census_name: str) -> str:
    """Turn a Census place name such as "Phoenix city, Arizona" into "Phoenix"."""
    return census_city_name(census_name)


# The 1-year survey covers places with 65,000+ people and is published yearly
# (except 2020, which the Census did not release because of the pandemic).
ACS1_FIRST_YEAR = 2015
ACS1_MISSING_YEARS = {2020}


def acs_request_url(year: int, params: dict[str, str], dataset: str = "acs5") -> str:
    return f"https://api.census.gov/data/{year}/acs/{dataset}?{urlencode(params)}"


def acs_dataset_exists(year: int, dataset: str) -> bool:
    """True when the Census has published ``dataset`` for ``year`` (no key needed)."""
    url = (
        f"https://api.census.gov/data/{year}/acs/{dataset}/variables/"
        f"{ACS_PROFILE_VARIABLES['medianRentBurden']}.json"
    )

    try:
        with urlopen(url, timeout=30) as response:
            return response.status == 200
    except OSError:  # HTTPError (404) and network errors both mean "not usable"
        return False


def latest_acs1_year(today_year: int) -> int:
    """Newest published 1-year survey; each year's release comes the next fall."""
    for year in range(today_year - 1, ACS1_FIRST_YEAR - 1, -1):
        if year not in ACS1_MISSING_YEARS and acs_dataset_exists(year, "acs1"):
            return year

    raise CensusApiError("No ACS 1-year survey could be found on the Census API.")


def acs1_years(latest_year: int) -> list[int]:
    return [
        year
        for year in range(ACS1_FIRST_YEAR, latest_year + 1)
        if year not in ACS1_MISSING_YEARS
    ]


def read_census_json(url: str, timeout: int) -> list[list[str]]:
    with urlopen(url, timeout=timeout) as response:
        body = response.read().decode("utf-8")
        final_url = response.geturl()

    if "missing_key" in final_url:
        raise CensusApiError(
            "The Census API requires a key. Set CENSUS_API_KEY "
            "(free at https://api.census.gov/data/key_signup.html)."
        )

    if "invalid_key" in final_url:
        raise CensusApiError(
            "The Census API rejected CENSUS_API_KEY. New keys must be activated "
            "with the link in the Census sign-up email; otherwise check the key "
            "for typos."
        )

    try:
        return json.loads(body)
    except json.JSONDecodeError as error:
        raise RuntimeError(
            "The Census API returned a non-JSON response. Check the API year and key."
        ) from error


def fetch_acs_places(
    api_key: str,
    year: int = LATEST_ACS5_YEAR,
    dataset: str = "acs5",
) -> list[dict[str, float | int | str | None]]:
    """Fetch the ACS profile of every Census place in the U.S. in one request.

    ``dataset`` is "acs5" (5-year estimates, every place) or "acs1" (1-year
    estimates, places with 65,000+ people).
    """
    params = {
        "get": f"NAME,{','.join(ACS_PROFILE_VARIABLES.values())}",
        "for": "place:*",
        "in": "state:*",
        "key": api_key,
    }
    payload = read_census_json(acs_request_url(year, params, dataset), timeout=120)
    headers, rows = payload[0], payload[1:]
    profiles = []

    for values in rows:
        raw = dict(zip(headers, values, strict=True))
        profiles.append(
            {
                "name": raw.get("NAME"),
                "stateFips": str(raw.get("state", "")).zfill(2),
                "placeFips": str(raw.get("place", "")).zfill(5),
                "year": year,
                **{
                    metric: parse_number(raw.get(variable))
                    for metric, variable in ACS_PROFILE_VARIABLES.items()
                },
            }
        )

    return profiles


def build_acs_place_observations(
    profile: dict[str, float | int | str | None],
    source: str = "census_acs",
) -> list[SourceObservation]:
    name = str(profile.get("name") or "").strip()
    state_fips = str(profile.get("stateFips") or "").zfill(2)
    place_fips = str(profile.get("placeFips") or "").zfill(5)
    year = int(profile.get("year") or 0)

    if not name or not year:
        raise ValueError("Census profile is missing its place name or year.")

    city = place_city_name(name)
    state = STATE_ABBREVIATIONS.get(state_fips, state_fips)
    observations: list[SourceObservation] = []

    for metric in ACS_PROFILE_VARIABLES:
        value = profile.get(metric)

        if not isinstance(value, (int, float)):
            continue

        observations.append(
            SourceObservation(
                source=source,
                metric=metric,
                region_id=f"place:{state_fips}:{place_fips}",
                region_name=city,
                region_type="place",
                state=state,
                date=f"{year}-01-01",
                value=float(value),
            )
        )

    return observations


def parse_number(value: str | None) -> float | None:
    if value is None or value in {"", "-666666666", "-999999999", "-888888888"}:
        return None

    try:
        number = float(value)
    except ValueError:
        return None

    # Census uses large negative numbers as "not available" codes.
    return None if number < 0 else number
