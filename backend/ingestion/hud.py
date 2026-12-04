from __future__ import annotations

import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from ingestion.models import SourceObservation


HUD_FMR_BASE_URL = "https://www.huduser.gov/hudapi/public/fmr"


def fetch_fair_market_rent_by_zip(
    zip_code: str,
    year: int,
    access_token: str,
) -> dict[str, object]:
    params = urlencode({"year": year})
    request = Request(
        f"{HUD_FMR_BASE_URL}/data/{zip_code}?{params}",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    with urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))


def build_hud_fmr_observations(
    payload: dict[str, object],
    zip_code: str,
    year: int,
) -> list[SourceObservation]:
    flattened = flatten_payload(payload)
    bedroom_aliases = {
        "fair_market_rent_0br": ["fmr0", "fmr_0", "efficiency"],
        "fair_market_rent_1br": ["fmr1", "fmr_1", "onebedroom"],
        "fair_market_rent_2br": ["fmr2", "fmr_2", "twobedroom"],
        "fair_market_rent_3br": ["fmr3", "fmr_3", "threebedroom"],
        "fair_market_rent_4br": ["fmr4", "fmr_4", "fourbedroom"],
    }
    normalized_values = {
        normalize_key(key): value for key, value in flattened.items()
    }
    state = first_text_value(normalized_values, ["state", "statecode", "stusps"])
    observations: list[SourceObservation] = []

    for metric, aliases in bedroom_aliases.items():
        raw_value = next(
            (
                normalized_values[normalize_key(alias)]
                for alias in aliases
                if normalize_key(alias) in normalized_values
            ),
            None,
        )
        value = parse_float(raw_value)

        if value is None:
            continue

        observations.append(
            SourceObservation(
                source="hud_fmr",
                metric=metric,
                region_id=zip_code.zfill(5),
                region_name=zip_code.zfill(5),
                region_type="zip",
                state=state,
                date=f"{year}-01-01",
                value=value,
            )
        )

    if not observations:
        raise ValueError("HUD response did not contain recognizable FMR values.")

    return observations


def flatten_payload(
    value: object,
    prefix: str = "",
) -> dict[str, object]:
    if not isinstance(value, dict):
        return {prefix: value}

    flattened: dict[str, object] = {}

    for key, child in value.items():
        child_prefix = f"{prefix}.{key}" if prefix else str(key)
        flattened.update(flatten_payload(child, child_prefix))

    return flattened


def normalize_key(value: str) -> str:
    return value.rsplit(".", maxsplit=1)[-1].lower().replace("-", "").replace("_", "")


def first_text_value(values: dict[str, object], keys: list[str]) -> str:
    for key in keys:
        value = values.get(normalize_key(key))

        if isinstance(value, str) and value.strip():
            return value.strip().upper()

    return ""


def parse_float(value: object) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)

    if not isinstance(value, str):
        return None

    try:
        return float(value.replace("$", "").replace(",", "").strip())
    except ValueError:
        return None
