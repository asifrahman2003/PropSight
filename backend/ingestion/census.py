from __future__ import annotations

import json
from urllib.parse import urlencode
from urllib.request import urlopen


ACS_PROFILE_VARIABLES = {
    "population": "B01003_001E",
    "medianHouseholdIncome": "B19013_001E",
    "medianGrossRent": "B25064_001E",
    "occupiedHousingUnits": "B25003_001E",
    "ownerOccupiedUnits": "B25003_002E",
    "renterOccupiedUnits": "B25003_003E",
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
        payload = json.loads(response.read().decode("utf-8"))

    headers = payload[0]
    values = payload[1]
    raw = dict(zip(headers, values, strict=True))

    return {
        "name": raw.get("NAME"),
        **{
            metric: parse_int(raw.get(variable))
            for metric, variable in ACS_PROFILE_VARIABLES.items()
        },
    }


def parse_int(value: str | None) -> int | None:
    if value in {None, "", "-666666666", "-999999999"}:
        return None

    try:
        return int(value)
    except ValueError:
        return None
