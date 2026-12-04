# File: backend/ingestion/hud.py
# Author: Asifur Rahman
# Purpose: Fetches HUD Fair Market Rent benchmarks by ZIP code (optional source, not shown on the site).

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
    """Call the HUD FMR API for one ZIP and year and return the raw JSON."""
    # HUD requires a personal bearer token; a 20 s timeout stops a hung
    # request from stalling the whole ingest run.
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
    """Turn a HUD response into one observation per bedroom count (0 to 4 BR)."""
    # Rather than depend on one fixed path into the nested HUD response,
    # flatten it and match each bedroom size against several known key
    # spellings (fmr1, fmr_1, onebedroom...).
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
        # First alias present wins; sizes with no usable value are skipped.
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
                # FMRs are monthly rents in dollars, published once per fiscal
                # year, so each is dated to 1 January of the year requested.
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
    """Flatten nested dicts into dotted keys, e.g. {"a": {"b": 1}} -> {"a.b": 1}."""
    # Lists are not expanded; they are kept as a single leaf value.
    if not isinstance(value, dict):
        return {prefix: value}

    flattened: dict[str, object] = {}

    for key, child in value.items():
        child_prefix = f"{prefix}.{key}" if prefix else str(key)
        flattened.update(flatten_payload(child, child_prefix))

    return flattened


def normalize_key(value: str) -> str:
    """Keep the last dotted segment, lower-cased, without "-" or "_"."""
    # Dropping the parent path means two keys with the same leaf name collide;
    # the later one in the payload wins.
    return value.rsplit(".", maxsplit=1)[-1].lower().replace("-", "").replace("_", "")


def first_text_value(values: dict[str, object], keys: list[str]) -> str:
    """Return the first non-blank string among keys, upper-cased, or ""."""
    for key in keys:
        value = values.get(normalize_key(key))

        if isinstance(value, str) and value.strip():
            return value.strip().upper()

    return ""


def parse_float(value: object) -> float | None:
    """Accept numbers or strings like "$1,234"; anything else gives None."""
    if isinstance(value, (int, float)):
        return float(value)

    if not isinstance(value, str):
        return None

    try:
        return float(value.replace("$", "").replace(",", "").strip())
    except ValueError:
        return None
