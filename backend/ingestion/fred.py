# File: backend/ingestion/fred.py
# Author: Asifur Rahman
# Purpose: Reads the Freddie Mac 30-year mortgage rate from Freddie Mac's file, with FRED as a fallback.

"""The Freddie Mac 30-year mortgage rate (Primary Mortgage Market Survey).

Two public CSVs carry the same weekly series, and neither needs a key:
    Freddie Mac   the publisher's own file (tried first)
    FRED          the St. Louis Fed's copy, series MORTGAGE30US (fallback)

FRED sometimes stalls requests from cloud servers such as GitHub Actions,
which is why the publisher's file comes first. Both parse to the same rows,
staged under the source key "fred" (kept for compatibility with stored data).
"""

from __future__ import annotations

import csv
from datetime import datetime
from pathlib import Path

from ingestion.models import SourceObservation

FREDDIE_MAC_PMMS_URL = "https://www.freddiemac.com/pmms/docs/PMMS_history.csv"
FRED_CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"

FRED_SERIES = {
    # metric key -> FRED series id
    "mortgageRate30": "MORTGAGE30US",
}

# FRED series id -> column in Freddie Mac's file
FREDDIE_MAC_COLUMNS = {"MORTGAGE30US": "pmms30"}

FRED_SOURCE_LABEL = "Freddie Mac PMMS"


def _observation(metric: str, series_id: str, day: str, value: float) -> SourceObservation:
    return SourceObservation(
        source="fred",
        metric=metric,
        region_id=f"us:{series_id}",
        region_name="United States",
        region_type="country",
        state="US",
        date=day,
        value=value,
    )


def parse_fred_csv(path: Path, metric: str, series_id: str) -> list[SourceObservation]:
    """FRED's file: ``observation_date,MORTGAGE30US`` with ISO dates."""
    observations: list[SourceObservation] = []

    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)

        if not reader.fieldnames or series_id not in reader.fieldnames:
            raise ValueError(f"{path.name} has no {series_id} column; got {reader.fieldnames}")

        date_column = reader.fieldnames[0]

        for row in reader:
            raw_value = (row.get(series_id) or "").strip()

            # FRED marks missing weeks with ".".
            if raw_value in {"", "."}:
                continue

            observations.append(_observation(metric, series_id, row[date_column], float(raw_value)))

    return observations


def parse_freddie_mac_csv(path: Path, metric: str, series_id: str) -> list[SourceObservation]:
    """Freddie Mac's file: ``date,pmms30,...`` with US-style dates (4/2/1971)."""
    column = FREDDIE_MAC_COLUMNS[series_id]
    observations: list[SourceObservation] = []

    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)

        if not reader.fieldnames or "date" not in reader.fieldnames or column not in reader.fieldnames:
            raise ValueError(f"{path.name} has no date/{column} columns; got {reader.fieldnames}")

        for row in reader:
            raw_value = (row.get(column) or "").strip()

            if not raw_value:
                continue

            day = datetime.strptime(row["date"].strip(), "%m/%d/%Y").date().isoformat()
            observations.append(_observation(metric, series_id, day, float(raw_value)))

    return observations
