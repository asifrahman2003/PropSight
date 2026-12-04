# File: backend/ingestion/models.py
# Author: Asifur Rahman
# Purpose: Shared data types for staged source observations and ingestion results.

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SourceObservation:
    source: str
    metric: str
    region_id: str
    region_name: str
    region_type: str
    state: str
    date: str
    value: float


@dataclass(frozen=True)
class IngestionResult:
    source: str
    metric: str
    observations: int
    regions: int
    notes: list[str]
