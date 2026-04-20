from __future__ import annotations

from datetime import datetime
from typing import Any


FORECAST_METHOD = "three-month moving-average delta baseline"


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
    deltas = {
        "homeValue": average_delta(trend, "homeValue"),
        "rent": average_delta(trend, "rent"),
        "affordability": average_delta(trend, "affordability"),
        "vacancyRate": average_delta(trend, "vacancyRate"),
    }

    last_point = trend[-1]
    last_month = datetime.strptime(last_point["month"], "%b %Y")
    projection = []

    current = {
        "homeValue": float(last_point["homeValue"]),
        "rent": float(last_point["rent"]),
        "affordability": float(last_point["affordability"]),
        "vacancyRate": float(last_point["vacancyRate"]),
    }

    for index in range(1, horizon_months + 1):
        for key, delta in deltas.items():
            current[key] += delta

        projection.append(
            {
                "month": format_month(add_months(last_month, index)),
                "homeValue": round(current["homeValue"]),
                "rent": round(current["rent"]),
                "affordability": round(current["affordability"], 1),
                "vacancyRate": round(current["vacancyRate"], 2),
                "forecast": True,
            }
        )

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


def average_delta(
    trend: list[dict[str, Any]],
    key: str,
    window: int = 3,
) -> float:
    start_index = max(1, len(trend) - window)
    values = [
        float(trend[index][key]) - float(trend[index - 1][key])
        for index in range(start_index, len(trend))
    ]

    return sum(values) / len(values)


def add_months(value: datetime, months: int) -> datetime:
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    return value.replace(year=year, month=month)


def format_month(value: datetime) -> str:
    return value.strftime("%b %Y")
