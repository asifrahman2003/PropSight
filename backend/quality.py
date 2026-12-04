# File: backend/quality.py
# Author: Asifur Rahman
# Purpose: Data-quality checks that must pass before a refresh may change the live data.

"""Data-quality checks that run before a refresh is allowed to change the app.

Errors block the refresh (nothing is written). Warnings are recorded in the
run summary but do not block it.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date

from ingestion.models import SourceObservation
from ingestion.names import place_match_key


# Plausible bounds for a U.S. city's latest value. Anything outside these is
# almost certainly a parsing problem or a broken upstream file.
VALUE_RANGES = {
    "zhvi": (10_000.0, 20_000_000.0),
    "zori": (200.0, 25_000.0),
    # Zillow metro market-speed metrics (raw values, before display scaling).
    "days_to_pending": (1.0, 365.0),
    "price_cut_share": (0.0, 1.0),
    "sale_to_list": (0.7, 1.3),
}

# Zillow's series are smoothed, so a city moving this much in one month points
# to bad data rather than a real market move.
MAX_MONTHLY_CHANGE = 0.20

# Catalog cities that must appear in the new file.
MIN_CATALOG_COVERAGE = 0.90

# A new file with far fewer rows than what is staged now was likely cut off.
MIN_ROW_RATIO = 0.80

# Zillow publishes monthly; data older than this is reported as stale.
STALE_AFTER_MONTHS = 4


@dataclass
class QualityReport:
    metric: str
    observations: int = 0
    regions: int = 0
    latest_month: str | None = None
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors

    def to_dict(self) -> dict[str, object]:
        return {
            "metric": self.metric,
            "observations": self.observations,
            "regions": self.regions,
            "latestMonth": self.latest_month,
            "errors": self.errors,
            "warnings": self.warnings,
        }


def region_key(city: str, state: str) -> tuple[str, str]:
    return place_match_key(city, state)


def check_zillow_metric(
    observations: list[SourceObservation],
    metric: str,
    catalog: set[tuple[str, str]],
    previous_count: int,
    today: date,
    max_monthly_change: float | None = MAX_MONTHLY_CHANGE,
) -> QualityReport:
    """Check a monthly Zillow series.

    ``max_monthly_change=None`` skips the one-month jump check, for seasonal
    series such as days to pending that legitimately swing month to month.
    """
    series: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)

    for observation in observations:
        key = region_key(observation.region_name, observation.state)
        series[key][observation.date[:7]] = observation.value

    report = QualityReport(
        metric=metric,
        observations=len(observations),
        regions=len(series),
    )

    if not catalog:
        report.errors.append("The market catalog is empty; nothing to refresh.")
        return report

    if not observations:
        report.errors.append(f"No {metric.upper()} rows matched the catalog.")
        return report

    covered = catalog & series.keys()
    missing = sorted(f"{city.title()}, {state.upper()}" for city, state in catalog - covered)

    if len(covered) < MIN_CATALOG_COVERAGE * len(catalog):
        report.errors.append(
            f"Only {len(covered)} of {len(catalog)} catalog cities are in the new "
            f"{metric.upper()} file (need {MIN_CATALOG_COVERAGE:.0%})."
        )
    elif missing:
        report.warnings.append(
            f"{len(missing)} catalog cities missing from {metric.upper()}: "
            + ", ".join(missing[:10])
        )

    if previous_count and len(observations) < MIN_ROW_RATIO * previous_count:
        report.errors.append(
            f"New {metric.upper()} file has {len(observations)} rows, down from "
            f"{previous_count} staged; the download may be truncated."
        )

    low, high = VALUE_RANGES.get(metric, (0.0, float("inf")))

    for key in sorted(covered):
        months = sorted(series[key])
        latest = months[-1]
        latest_value = series[key][latest]
        label = f"{key[0].title()}, {key[1].upper()}"

        if not low <= latest_value <= high:
            report.errors.append(
                f"{label} {metric.upper()} {latest} is {latest_value:,.0f}, "
                f"outside the plausible range {low:,.0f}-{high:,.0f}."
            )

        if max_monthly_change is not None and len(months) >= 2:
            previous_value = series[key][months[-2]]

            if previous_value > 0:
                change = latest_value / previous_value - 1

                if abs(change) > max_monthly_change:
                    report.errors.append(
                        f"{label} {metric.upper()} moved {change:+.1%} in one "
                        f"month ({months[-2]} to {latest})."
                    )

    report.latest_month = max(
        (max(series[key]) for key in covered),
        default=None,
    )

    if report.latest_month:
        year, month = (int(part) for part in report.latest_month.split("-"))
        age_months = (today.year - year) * 12 + (today.month - month)

        if age_months > STALE_AFTER_MONTHS:
            report.warnings.append(
                f"Latest {metric.upper()} month is {report.latest_month}, "
                f"{age_months} months old."
            )

    return report


# Plausible bounds for a U.S. city's Census values.
PLACE_VALUE_RANGES = {
    "population": (1_000.0, 20_000_000.0),
    "medianHouseholdIncome": (10_000.0, 500_000.0),
    "medianGrossRent": (200.0, 10_000.0),
    "renterOccupiedUnits": (100.0, 10_000_000.0),
    "forRentUnits": (0.0, 1_000_000.0),
    "rentedNotOccupiedUnits": (0.0, 1_000_000.0),
    # The 5-year survey caps this at 50 ("50% or more"); the 1-year survey can
    # report slightly higher (Menifee, CA: 51 in 2025).
    "medianRentBurden": (5.0, 60.0),
    # Taxes are capped at 10,001 ($10,000+). Home values are capped at
    # 2,000,001 in the 5-year survey but not the 1-year (Sunnyvale, CA:
    # $2,089,200 in 2025).
    "medianRealEstateTaxes": (50.0, 10_001.0),
    "medianOwnerHomeValue": (20_000.0, 5_000_000.0),
}

ACS_REQUIRED_METRICS = [
    "population",
    "renterOccupiedUnits",
    "forRentUnits",
    "rentedNotOccupiedUnits",
    "medianRentBurden",
    "medianRealEstateTaxes",
    "medianOwnerHomeValue",
]

# The 1-year survey's rental vacancy detail (B25004) is published for only
# some cities, so it is optional there; everything else is required.
ACS1_REQUIRED_METRICS = [
    metric
    for metric in ACS_REQUIRED_METRICS
    if metric not in {"forRentUnits", "rentedNotOccupiedUnits"}
]

MAX_RENTAL_VACANCY = 30.0


def check_place_source(
    label: str,
    observations: list[SourceObservation],
    required_metrics: list[str],
    catalog: set[tuple[str, str]],
    previous_count: int,
    min_coverage: float = MIN_CATALOG_COVERAGE,
) -> QualityReport:
    """Check a once-a-year Census source (one value per place and metric).

    ``min_coverage`` is lower for sources that only cover some cities by
    design (the ACS 1-year survey skips places under 65,000 people).
    """
    values: dict[str, dict[tuple[str, str], float]] = defaultdict(dict)

    for observation in observations:
        key = region_key(observation.region_name, observation.state)
        current = values[observation.metric].get(key)

        # Same-named places in one state: keep the larger value, matching how
        # promotion picks the bigger place.
        if current is None or observation.value > current:
            values[observation.metric][key] = observation.value

    report = QualityReport(
        metric=label,
        observations=len(observations),
        regions=len({key for per_metric in values.values() for key in per_metric}),
        latest_month=max((o.date[:7] for o in observations), default=None),
    )

    if not catalog:
        report.errors.append("The market catalog is empty; nothing to refresh.")
        return report

    if previous_count and len(observations) < MIN_ROW_RATIO * previous_count:
        report.errors.append(
            f"New {label} data has {len(observations)} rows, down from "
            f"{previous_count} staged; the download may be truncated."
        )

    for metric in required_metrics:
        covered = catalog & values[metric].keys()
        missing = sorted(
            f"{city.title()}, {state.upper()}" for city, state in catalog - covered
        )

        if len(covered) < min_coverage * len(catalog):
            report.errors.append(
                f"Only {len(covered)} of {len(catalog)} catalog cities have "
                f"{label} {metric} (need {min_coverage:.0%})."
            )
        elif missing:
            report.warnings.append(
                f"{len(missing)} catalog cities missing {label} {metric}: "
                + ", ".join(missing[:10])
            )

        low, high = PLACE_VALUE_RANGES.get(metric, (0.0, float("inf")))

        for key in sorted(covered):
            value = values[metric][key]

            if not low <= value <= high:
                report.errors.append(
                    f"{key[0].title()}, {key[1].upper()} {label} {metric} is "
                    f"{value:,.0f}, outside the plausible range {low:,.0f}-{high:,.0f}."
                )

    if "forRentUnits" in required_metrics:
        for key in sorted(catalog):
            renters = values["renterOccupiedUnits"].get(key)
            for_rent = values["forRentUnits"].get(key)
            rented = values["rentedNotOccupiedUnits"].get(key, 0.0)

            if renters is None or for_rent is None:
                continue

            stock = renters + for_rent + rented
            rate = for_rent / stock * 100 if stock else 0.0

            if rate > MAX_RENTAL_VACANCY:
                report.errors.append(
                    f"{key[0].title()}, {key[1].upper()} rental vacancy would be "
                    f"{rate:.1f}%, above the plausible {MAX_RENTAL_VACANCY:.0f}%."
                )

    return report


def check_national_series(
    label: str,
    observations: list[SourceObservation],
    value_range: tuple[float, float],
    today: date,
    stale_after_days: int,
) -> QualityReport:
    """Check a single national time series such as the weekly mortgage rate."""
    report = QualityReport(metric=label, observations=len(observations), regions=1)

    if not observations:
        report.errors.append(f"The {label} series is empty.")
        return report

    latest = max(observations, key=lambda observation: observation.date)
    report.latest_month = latest.date[:7]
    low, high = value_range

    if not low <= latest.value <= high:
        report.errors.append(
            f"Latest {label} is {latest.value} on {latest.date}, outside the "
            f"plausible range {low}-{high}."
        )

    age_days = (today - date.fromisoformat(latest.date[:10])).days

    if age_days > stale_after_days:
        report.warnings.append(f"Latest {label} is from {latest.date}, {age_days} days old.")

    return report
