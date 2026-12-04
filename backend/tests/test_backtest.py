# File: backend/tests/test_backtest.py
# Author: Asifur Rahman
# Purpose: Tests for the forecast backtest and its warnings.

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backtest import (  # noqa: E402
    add_warnings,
    backtest_series,
    month_label,
    month_number,
    run_backtest,
    summarize,
)
from forecasting import build_forecast, project  # noqa: E402


def monthly(start: str, values: list[float]) -> dict[str, float]:
    first = month_number(start)
    return {month_label(first + index): value for index, value in enumerate(values)}


class ProjectTestCase(unittest.TestCase):
    def test_full_and_damped_trend(self) -> None:
        values = [100, 110, 120, 130]  # +10 a month

        self.assertEqual(project(values, 3), [140, 150, 160])
        self.assertEqual(project(values, 2, damping=0.5), [135, 140])

    def test_live_forecast_damps_rent_but_not_home_values(self) -> None:
        trend = [
            {"month": month, "homeValue": 100_000 + 1_000 * i, "rent": 1_000 + 10 * i,
             "rentBurden": 30, "vacancyRate": 5}
            for i, month in enumerate(["Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026"])
        ]
        forecast = build_forecast({"id": "x", "trend": trend}, horizon_months=1)
        point = forecast["projection"][0]

        self.assertEqual(point["homeValue"], 104_000)  # full +1,000 trend
        self.assertEqual(point["rent"], 1_035)  # half of the +10 trend


class BacktestSeriesTestCase(unittest.TestCase):
    def test_straight_line_is_predicted_exactly(self) -> None:
        series = monthly("2018-01", [1_000 + 10 * i for i in range(40)])

        errors = backtest_series(series, damping=1.0)

        self.assertTrue(errors[3])
        self.assertTrue(all(model < 1e-9 for _, model, _ in errors[3]))
        self.assertTrue(all(naive > 0 for _, _, naive in errors[3]))
        self.assertTrue(all(month >= "2019-01" for month, _, _ in errors[1]))

    def test_gaps_are_skipped_not_guessed(self) -> None:
        series = monthly("2019-01", [1_000 + 10 * i for i in range(12)])
        del series["2019-07"]

        errors = backtest_series(series, start="2019-01")
        months = {month for month, _, _ in errors[1]}

        # No forecast may use July as history or predict it.
        self.assertFalse(months & {"2019-06", "2019-07", "2019-08", "2019-09", "2019-10"})

    def test_summary_counts_wins_against_naive(self) -> None:
        summary = summarize([("2024-01", 1.0, 2.0), ("2024-02", 3.0, 1.0)])

        self.assertEqual(summary["cases"], 2)
        self.assertEqual(summary["mape"], 2.0)
        self.assertEqual(summary["naiveMape"], 1.5)
        self.assertEqual(summary["beatsNaiveShare"], 0.5)


class RunBacktestTestCase(unittest.TestCase):
    def test_reports_all_and_out_of_sample_results(self) -> None:
        line = [1_000 + 10 * i for i in range(96)]
        result = run_backtest({"steady-tx": {"zhvi": monthly("2018-01", line),
                                             "zori": monthly("2018-01", line)}})
        home = result["summary"]["metrics"]["homeValue"]["3"]

        self.assertGreater(home["all"]["cases"], home["outOfSample"]["cases"])
        self.assertGreater(home["outOfSample"]["cases"], 0)
        self.assertEqual(result["markets"]["steady-tx"]["homeValueMape3m"], 0.0)

    def test_warnings_flag_outliers_only(self) -> None:
        markets = {
            f"m{i}": {"homeValueMape3m": 1.0, "rentMape3m": 1.5, "rentYoY": 3.0}
            for i in range(10)
        }
        markets["jumpy"] = {"homeValueMape3m": 1.0, "rentMape3m": 1.5, "rentYoY": 25.8}
        markets["missy"] = {"homeValueMape3m": 4.0, "rentMape3m": 1.5, "rentYoY": 2.0}

        add_warnings(markets)

        self.assertEqual(markets["m0"]["warnings"], [])
        self.assertIn("+25.8%", markets["jumpy"]["warnings"][0])
        self.assertIn("home value forecast", markets["missy"]["warnings"][0])


if __name__ == "__main__":
    unittest.main()
