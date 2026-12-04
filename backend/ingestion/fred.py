"""Federal Reserve Economic Data (FRED) series, read from FRED's public CSV.

The CSV download needs no API key. Series used:
    MORTGAGE30US  Freddie Mac 30-year fixed rate mortgage average (weekly, %)
"""

from __future__ import annotations

import csv
from pathlib import Path

from ingestion.models import SourceObservation

FRED_CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"

FRED_SERIES = {
    # metric key -> FRED series id
    "mortgageRate30": "MORTGAGE30US",
}

FRED_SOURCE_LABEL = "Freddie Mac PMMS via FRED"


def parse_fred_csv(path: Path, metric: str, series_id: str) -> list[SourceObservation]:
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

            observations.append(
                SourceObservation(
                    source="fred",
                    metric=metric,
                    region_id=f"us:{series_id}",
                    region_name="United States",
                    region_type="country",
                    state="US",
                    date=row[date_column],
                    value=float(raw_value),
                )
            )

    return observations
