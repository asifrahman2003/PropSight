# File: backend/forecasting.py
# Author: Asifur Rahman
# Purpose: The 3-month home value and rent forecast (recent-trend method) shared by the API and the backtest.

from __future__ import annotations

from datetime import datetime
from typing import Any


FORECAST_METHOD = (
    "recent trend: the average of the last three monthly changes, at full "
    "strength for home values and half strength for rents"
)

# Number of recent month-over-month changes averaged into the trend.
TREND_WINDOW = 3

# How much of the recent trend to carry forward, per series. Chosen by
# backtesting (backtest.py) on 2019-2023 and checked on 2024-2026, which the
# choice never saw: at full strength the rent forecast overshot (rents turn
# with the seasons), while home values follow their trend.
TREND_DAMPING = {
    "homeValue": 1.0,
    "rent": 0.5,
    "rentBurden": 1.0,
    "vacancyRate": 1.0,
}


def average_change(values: list[float], window: int = TREND_WINDOW) -> float:
    """Mean of the last ``window`` month-over-month changes in ``values``."""
    start = max(1, len(values) - window)
    changes = [values[index] - values[index - 1] for index in range(start, len(values))]
    return sum(changes) / len(changes)


def project(
    values: list[float],
    horizon: int,
    damping: float = 1.0,
    window: int = TREND_WINDOW,
) -> list[float]:
    """Continue ``values`` for ``horizon`` months at ``damping`` x the recent change.

    This is the whole forecast model; the live forecast and the backtest
    (backtest.py) both call it, so what is measured is what is shown.
    """
    change = average_change(values, window) * damping
    return [values[-1] + change * step for step in range(1, horizon + 1)]


def build_forecast(
    market: dict[str, Any],
    horizon_months: int = 3,
) -> dict[str, Any]:
    trend = market["trend"]

    if len(trend) < 2:
        return {
            "marketId": market["id"],
            "method": FORECAST_METHOD,
            "horizonMonths": horizon_months,
            "generatedFrom": None,
            "projection": [],
        }

    horizon_months = max(1, min(horizon_months, 12))
    keys = ("homeValue", "rent", "rentBurden", "vacancyRate")
    paths = {
        key: project(
            [float(point[key]) for point in trend],
            horizon_months,
            damping=TREND_DAMPING[key],
        )
        for key in keys
    }
    last_point = trend[-1]
    last_month = datetime.strptime(last_point["month"], "%b %Y")
    projection = [
        {
            "month": format_month(add_months(last_month, step + 1)),
            "homeValue": round(paths["homeValue"][step]),
            "rent": round(paths["rent"][step]),
            "rentBurden": round(paths["rentBurden"][step], 1),
            "vacancyRate": round(paths["vacancyRate"][step], 2),
            "forecast": True,
        }
        for step in range(horizon_months)
    ]

    return {
        "marketId": market["id"],
        "method": FORECAST_METHOD,
        "horizonMonths": horizon_months,
        "generatedFrom": {
            "startMonth": trend[max(0, len(trend) - 4)]["month"],
            "endMonth": last_point["month"],
        },
        "projection": projection,
    }


def add_months(value: datetime, months: int) -> datetime:
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    return value.replace(year=year, month=month)


def format_month(value: datetime) -> str:
    return value.strftime("%b %Y")
