# File: backend/backtest.py
# Author: Asifur Rahman
# Purpose: Backtests the forecast against history and compares it with a naive no-change forecast.

"""Measure how accurate the forecast has been, by replaying history.

    npm run backtest      run on the data already loaded, store, and print it

For every market and every month since BACKTEST_START, the forecast is made
from only the data available that month and compared with what Zillow
reported 1, 2, and 3 months later. The same is done for a naive "no change"
forecast (next month equals this month); a model is only worth showing if it
beats that. Results are stored so the API can show each market's typical
error next to its forecast, and markets whose data looks unreliable get
plain-language warnings.
"""

from __future__ import annotations

import json
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from forecasting import FORECAST_METHOD, TREND_DAMPING, TREND_WINDOW, project

HORIZONS = (1, 2, 3)
BACKTEST_START = "2019-01"
# Forecasts made from this month on were never used to choose the model
# (TREND_DAMPING was picked on 2019-2023), so they are a fair test.
OUT_OF_SAMPLE_START = "2024-01"
METRICS = {"zhvi": "homeValue", "zori": "rent"}

# A market's 3-month error this many times the national median is flagged.
NOISY_ERROR_MULTIPLE = 3.0
# A year-over-year rent move this large (either way) is flagged.
UNUSUAL_RENT_CHANGE = 15.0

Series = dict[str, float]  # "YYYY-MM" -> value


def month_number(month: str) -> int:
    year, number = month.split("-")
    return int(year) * 12 + int(number) - 1


def month_label(number: int) -> str:
    return f"{number // 12:04d}-{number % 12 + 1:02d}"


Error = tuple[str, float, float]  # (forecast month, model APE, naive APE)


def backtest_series(
    series: Series,
    damping: float = 1.0,
    start: str = BACKTEST_START,
    horizons: tuple[int, ...] = HORIZONS,
) -> dict[int, list[Error]]:
    """Absolute percent errors of the model and the naive forecast, per horizon.

    A forecast is only scored when the months it uses and the month it
    predicts are all present, so gaps in a series are skipped, not guessed.
    """
    errors: dict[int, list[Error]] = {h: [] for h in horizons}

    if not series:
        return errors

    numbers = {month_number(month): value for month, value in series.items()}
    first, last = min(numbers), max(numbers)

    for cutoff in range(max(first + TREND_WINDOW, month_number(start)), last):
        history_months = range(cutoff - TREND_WINDOW, cutoff + 1)

        if any(month not in numbers for month in history_months):
            continue

        history = [numbers[month] for month in history_months]
        path = project(history, max(horizons), damping=damping)

        for horizon in horizons:
            actual = numbers.get(cutoff + horizon)

            if not actual:
                continue

            model_error = abs(path[horizon - 1] - actual) / actual * 100
            naive_error = abs(history[-1] - actual) / actual * 100
            errors[horizon].append((month_label(cutoff), model_error, naive_error))

    return errors


def summarize(errors: list[Error]) -> dict[str, float | int | None]:
    if not errors:
        return {"cases": 0, "mape": None, "medianApe": None, "naiveMape": None, "beatsNaiveShare": None}

    model = [error[1] for error in errors]
    naive = [error[2] for error in errors]
    return {
        "cases": len(errors),
        "mape": round(statistics.fmean(model), 3),
        "medianApe": round(statistics.median(model), 3),
        "naiveMape": round(statistics.fmean(naive), 3),
        # Share of forecasts closer to the actual value than "no change" was.
        "beatsNaiveShare": round(sum(1 for _, m, n in errors if m < n) / len(errors), 3),
    }


def year_over_year(series: Series) -> float | None:
    if not series:
        return None

    latest = max(series)
    prior = month_label(month_number(latest) - 12)
    previous = series.get(prior)
    return (series[latest] / previous - 1) * 100 if previous else None


def run_backtest(series_by_market: dict[str, dict[str, Series]]) -> dict[str, Any]:
    """Backtest every market; return the overall summary and per-market results."""
    pooled: dict[str, dict[int, list[Error]]] = {metric: defaultdict(list) for metric in METRICS}
    per_market: dict[str, dict[str, Any]] = {}
    months_covered: set[str] = set()

    for market_id, metrics in series_by_market.items():
        market_errors: dict[str, float | None] = {}

        for metric in METRICS:
            series = metrics.get(metric, {})
            errors = backtest_series(series, damping=TREND_DAMPING[METRICS[metric]])
            months_covered.update(month for month in series if month >= BACKTEST_START)

            for horizon, pairs in errors.items():
                pooled[metric][horizon].extend(pairs)

            three_month = errors.get(3, [])
            market_errors[metric] = (
                round(statistics.fmean(error[1] for error in three_month), 2)
                if three_month
                else None
            )

        per_market[market_id] = {
            "homeValueMape3m": market_errors["zhvi"],
            "rentMape3m": market_errors["zori"],
            "rentYoY": year_over_year(metrics.get("zori", {})),
        }

    summary = {
        "method": FORECAST_METHOD,
        "comparedWith": "naive no-change forecast",
        "start": BACKTEST_START,
        "outOfSampleStart": OUT_OF_SAMPLE_START,
        "end": max(months_covered) if months_covered else None,
        "markets": len(series_by_market),
        "metrics": {
            METRICS[metric]: {
                str(horizon): {
                    "all": summarize(errors),
                    "outOfSample": summarize(
                        [error for error in errors if error[0] >= OUT_OF_SAMPLE_START]
                    ),
                }
                for horizon, errors in by_horizon.items()
            }
            for metric, by_horizon in pooled.items()
        },
    }

    add_warnings(per_market)
    return {"summary": summary, "markets": per_market}


def add_warnings(per_market: dict[str, dict[str, Any]]) -> None:
    """Attach plain-language data warnings to markets that stand out."""
    medians = {
        key: statistics.median(values)
        for key in ("homeValueMape3m", "rentMape3m")
        if (values := [m[key] for m in per_market.values() if m[key] is not None])
    }

    for result in per_market.values():
        warnings: list[str] = []
        rent_yoy = result["rentYoY"]

        if rent_yoy is not None and abs(rent_yoy) >= UNUSUAL_RENT_CHANGE:
            warnings.append(
                f"Zillow's rent index moved {rent_yoy:+.1f}% in a year here, an "
                "unusually large change; check local listings before relying on it."
            )

        for key, label in (("rentMape3m", "rent"), ("homeValueMape3m", "home value")):
            error = result[key]

            typical = medians.get(key)

            if error is not None and typical and error >= NOISY_ERROR_MULTIPLE * typical:
                warnings.append(
                    f"The {label} forecast has missed by {error:.1f}% on average at 3 "
                    f"months here, about {error / typical:.0f}x the typical market."
                )

        result["warnings"] = warnings
        result["rentYoY"] = round(rent_yoy, 2) if rent_yoy is not None else None


def load_and_store() -> dict[str, Any]:
    """Backtest the Zillow data in staging and save the results."""
    from database import load_zillow_series_by_market, store_backtest

    result = run_backtest(load_zillow_series_by_market())
    store_backtest(result)
    return result


def main() -> None:
    from database import initialize_database

    initialize_database()
    result = load_and_store()
    print(json.dumps(result["summary"], indent=2))
    flagged = {
        market_id: market["warnings"]
        for market_id, market in result["markets"].items()
        if market["warnings"]
    }
    print(json.dumps({"flaggedMarkets": len(flagged), "examples": dict(list(flagged.items())[:5])}, indent=2))
    print(f"Stored at {datetime.now(timezone.utc).isoformat(timespec='seconds')}")


if __name__ == "__main__":
    main()
