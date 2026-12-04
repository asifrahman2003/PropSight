from __future__ import annotations

import json
import re
from urllib.parse import urlencode
from urllib.request import urlopen

from ingestion.models import SourceObservation


ACS_PROFILE_VARIABLES = {
    "population": "B01003_001E",
    "medianHouseholdIncome": "B19013_001E",
    "medianGrossRent": "B25064_001E",
    "totalHousingUnits": "B25001_001E",
    "occupiedHousingUnits": "B25003_001E",
    "ownerOccupiedUnits": "B25003_002E",
    "renterOccupiedUnits": "B25003_003E",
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
    year: int = 2022,
    api_key: str | None = None,
) -> dict[str, int | str | None]:
    params = {
        "get": f"NAME,{','.join(ACS_PROFILE_VARIABLES.values())}",
        "for": f"place:{place_fips}",
        "in": f"state:{state_fips}",
    }

    if api_key:
        params["key"] = api_key

    url = (
        f"https://api.census.gov/data/{year}/acs/acs5?"
        f"{urlencode(params)}"
    )

    with urlopen(url, timeout=20) as response:
        body = response.read().decode("utf-8")
        final_url = response.geturl()

    if "missing_key" in final_url:
        raise RuntimeError(
            "The Census API requires a key. Set CENSUS_API_KEY or pass --api-key."
        )

    try:
        payload = json.loads(body)
    except json.JSONDecodeError as error:
        raise RuntimeError(
            "The Census API returned a non-JSON response. Check the API year and key."
        ) from error

    headers = payload[0]
    values = payload[1]
    raw = dict(zip(headers, values, strict=True))

    return {
        "name": raw.get("NAME"),
        "stateFips": state_fips.zfill(2),
        "placeFips": place_fips.zfill(5),
        "year": year,
        **{
            metric: parse_int(raw.get(variable))
            for metric, variable in ACS_PROFILE_VARIABLES.items()
        },
    }


def build_acs_place_observations(
    profile: dict[str, int | str | None],
) -> list[SourceObservation]:
    name = str(profile.get("name") or "").strip()
    state_fips = str(profile.get("stateFips") or "").zfill(2)
    place_fips = str(profile.get("placeFips") or "").zfill(5)
    year = int(profile.get("year") or 0)

    if not name or not year:
        raise ValueError("Census profile is missing its place name or year.")

    city = re.sub(
        r"\s+(city|town|village|borough|municipality|CDP)$",
        "",
        name.split(",", maxsplit=1)[0],
        flags=re.IGNORECASE,
    )
    state = STATE_ABBREVIATIONS.get(state_fips, state_fips)
    observations: list[SourceObservation] = []

    for metric in ACS_PROFILE_VARIABLES:
        value = profile.get(metric)

        if not isinstance(value, int):
            continue

        observations.append(
            SourceObservation(
                source="census_acs",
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


def parse_int(value: str | None) -> int | None:
    if value in {None, "", "-666666666", "-999999999"}:
        return None

    try:
        return int(value)
    except ValueError:
        return None
