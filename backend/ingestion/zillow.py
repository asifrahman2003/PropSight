# File: backend/ingestion/zillow.py
# Author: Asifur Rahman
# Purpose: Parses Zillow Research CSV files (home values, rents, metro market speed) into observations.

from __future__ import annotations

import csv
import re
from pathlib import Path

from ingestion.models import IngestionResult, SourceObservation
from ingestion.names import place_match_key


# Zillow CSVs are "wide": one row per region and one column per month,
# headed YYYY-MM-DD (month end) or YYYY-MM. Every other column is metadata.
DATE_COLUMN_PATTERN = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")


def parse_zillow_csv(
    csv_path: Path,
    metric: str,
    region_type: str = "market",
    limit_rows: int | None = None,
    region_names: set[str] | None = None,
    region_keys: set[tuple[str, str]] | None = None,
) -> tuple[list[SourceObservation], IngestionResult]:
    """Parse a Zillow wide CSV into observations.

    Filter rows with ``region_names`` (lowercase "city" or "city:st" strings,
    used by the ingest CLI) or ``region_keys`` (``place_match_key`` tuples,
    which also match spelling variants such as "St." and "Saint").
    """
    observations: list[SourceObservation] = []
    regions: set[str] = set()
    notes: list[str] = []

    # utf-8-sig strips a byte-order mark, which would otherwise end up glued
    # to the first header name.
    with csv_path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)

        if not reader.fieldnames:
            raise ValueError(f"No headers found in {csv_path}")

        date_columns = [
            column for column in reader.fieldnames if DATE_COLUMN_PATTERN.match(column)
        ]

        if not date_columns:
            raise ValueError(
                "No date columns found. Expected Zillow-style columns like 2024-01-31."
            )

        for row_index, row in enumerate(reader):
            if limit_rows is not None and row_index >= limit_rows:
                notes.append(f"Stopped after {limit_rows} rows by request.")
                break

            # Header names differ between Zillow files, so try several.
            region_name = first_value(row, ["RegionName", "Region", "City"])
            state = first_value(row, ["StateName", "State", "StateCode"])
            row_region_type = first_value(row, ["RegionType"]) or region_type
            region_id = first_value(row, ["RegionID", "RegionId", "RegionUID"])

            if not region_name:
                notes.append(f"Skipped row {row_index + 1}: missing region name.")
                continue

            if (
                region_keys is not None
                and place_match_key(region_name, state) not in region_keys
            ):
                continue

            if region_names:
                normalized_name = region_name.strip().lower()
                normalized_region = f"{normalized_name}:{state.strip().lower()}"

                if (
                    normalized_name not in region_names
                    and normalized_region not in region_names
                ):
                    continue

            # Build a stable id when the file has none, so re-runs upsert the
            # same rows instead of creating duplicates.
            if not region_id:
                region_id = f"{row_region_type}:{state}:{region_name}".lower()

            regions.add(region_id)

            # Unpivot: one observation per non-empty month cell. Early months
            # are often blank for regions Zillow started tracking later.
            for date_column in date_columns:
                value = parse_number(row.get(date_column, ""))

                if value is None:
                    continue

                observations.append(
                    SourceObservation(
                        source="zillow",
                        metric=metric,
                        region_id=region_id,
                        region_name=region_name,
                        region_type=row_region_type,
                        state=state,
                        date=normalize_date(date_column),
                        value=value,
                    )
                )

    return observations, IngestionResult(
        source="zillow",
        metric=metric,
        observations=len(observations),
        regions=len(regions),
        notes=notes,
    )


def first_value(row: dict[str, str], candidates: list[str]) -> str:
    """Return the first non-empty column among candidates, stripped, or ""."""
    for candidate in candidates:
        value = row.get(candidate)

        if value:
            return value.strip()

    return ""


def parse_number(value: str | None) -> float | None:
    """Parse a cell like "$412,300" to a float; blank or invalid gives None."""
    if value is None:
        return None

    normalized = value.strip().replace(",", "").replace("$", "")

    if not normalized:
        return None

    try:
        return float(normalized)
    except ValueError:
        return None


def normalize_date(value: str) -> str:
    """Store every date as YYYY-MM-DD; a bare YYYY-MM becomes the 1st."""
    return value if len(value) == 10 else f"{value}-01"
