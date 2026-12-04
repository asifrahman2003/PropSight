# File: backend/ingestion/population.py
# Author: Asifur Rahman
# Purpose: Reads U.S. Census city population estimates.

"""U.S. Census Bureau city population estimates (Population Estimates Program).

These are the official yearly July 1 population estimates for incorporated
places. They are more current than the ACS 5-year population, so they are the
source for each market's population.
"""

from __future__ import annotations

import csv
import re
from pathlib import Path

from ingestion.census import STATE_ABBREVIATIONS, place_city_name
from ingestion.models import SourceObservation

POPULATION_ESTIMATES_URL = (
    "https://www2.census.gov/programs-surveys/popest/datasets/"
    "2020-2025/cities/totals/sub-est2025.csv"
)

# Summary level 162 = incorporated place (one row per city, not split by county).
INCORPORATED_PLACE = "162"
ESTIMATE_COLUMN = re.compile(r"^POPESTIMATE(\d{4})$")


def parse_population_estimates(csv_path: Path) -> list[SourceObservation]:
    observations: list[SourceObservation] = []

    with csv_path.open(newline="", encoding="latin-1") as file:
        reader = csv.DictReader(file)
        years = sorted(
            int(match.group(1))
            for column in reader.fieldnames or []
            if (match := ESTIMATE_COLUMN.match(column))
        )

        if not years:
            raise ValueError(f"No POPESTIMATE columns found in {csv_path}")

        latest_year = years[-1]

        for row in reader:
            if row.get("SUMLEV") != INCORPORATED_PLACE:
                continue

            state_fips = row["STATE"].zfill(2)
            place_fips = row["PLACE"].zfill(5)

            try:
                value = float(row[f"POPESTIMATE{latest_year}"])
            except (KeyError, ValueError):
                continue

            observations.append(
                SourceObservation(
                    source="census_pep",
                    metric="population",
                    region_id=f"place:{state_fips}:{place_fips}",
                    region_name=place_city_name(row["NAME"]),
                    region_type="place",
                    state=STATE_ABBREVIATIONS.get(state_fips, state_fips),
                    date=f"{latest_year}-07-01",
                    value=value,
                )
            )

    return observations
