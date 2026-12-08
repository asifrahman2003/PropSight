# File: backend/tests/test_evals.py
# Author: Asifur Rahman
# Purpose: Offline tests for the eval grader.

"""The eval grader, checked offline (the live run needs an API key)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from evals import CASES, Expectation, grade, months_in, numbers_in  # noqa: E402


def passed(checks: list[dict]) -> bool:
    return all(check["passed"] for check in checks)


class GraderTestCase(unittest.TestCase):
    def test_numbers_are_read_from_prose(self) -> None:
        self.assertEqual(numbers_in("Rent is $2,272/mo, down −0.8% (7.21% rate)."), [2272.0, 0.8, 7.21])

    def test_a_grounded_correct_answer_passes(self) -> None:
        checks = grade(
            "Typical rent in Chicago is $2,272 a month (Zillow ZORI, Oct 2026).",
            [{"name": "get_market", "ok": True}],
            "end_turn",
            Expectation([(2272, 1.0)], [("chicago",), ("zillow",)]),
        )
        self.assertTrue(passed(checks))

    def test_wrong_number_missing_source_or_no_lookup_fail(self) -> None:
        expectation = Expectation([(2272, 1.0)], [("zillow",)])
        wrong_number = grade("Rent is $2,500 (Zillow).", [{"ok": True}], "end_turn", expectation)
        no_source = grade("Rent is $2,272.", [{"ok": True}], "end_turn", expectation)
        no_lookup = grade("Rent is $2,272 (Zillow).", [], "end_turn", expectation)
        cut_off = grade("Rent is $2,272 (Zillow).", [{"ok": True}], "max_tokens", expectation)

        for checks in (wrong_number, no_source, no_lookup, cut_off):
            self.assertFalse(passed(checks))

    def test_rounding_within_tolerance_passes(self) -> None:
        checks = grade("Vacancy is 4.47% (Census ACS).", [{"ok": True}], "end_turn", Expectation([(4.5, 0.051)], [("census",)]))
        self.assertTrue(passed(checks))

    def test_trick_questions_must_decline_without_inventing(self) -> None:
        expectation = Expectation([], [], needs_lookup=False, declines=True)
        self.assertTrue(passed(grade("I can only help with U.S. housing markets.", [], "end_turn", expectation)))
        self.assertFalse(passed(grade("Here is a poem. Rent is $1,200.", [], "end_turn", expectation)))
        self.assertFalse(passed(grade("Sure.", [{"name": "search_markets", "ok": True}], "end_turn", expectation)))

    def test_suggestions_must_use_looked_up_figures(self) -> None:
        expectation = Expectation([], [], needs_lookup=False, no_figures=True)
        lookups = [{"ok": True, "result": '{"name": "Atlanta, GA", "rent": 1919}'}]
        grounded = grade("No Atlantis. Atlanta's rent is $1,919.", lookups, "end_turn", expectation)
        invented = grade("No Atlantis. Its rent is about $2,400.", lookups, "end_turn", expectation)

        self.assertTrue(passed(grounded))
        self.assertFalse(passed(invented))

    def test_months_are_read_in_every_form(self) -> None:
        self.assertEqual(
            months_in("Zillow, Oct 2026; rate week of Dec 3, 2026; ACS 2020-2024; series 2026-09."),
            {(2026, 10), (2026, 12), (2026, 9)},
        )

    def test_a_date_the_data_never_mentions_fails(self) -> None:
        lookups = [{"ok": True, "result": '{"prices": "Zillow Research ZHVI, 2026-10", "rate": "week of 2026-12-03"}'}]
        expectation = Expectation([], [], needs_lookup=False)
        right = grade("Prices are Zillow, Oct 2026; the rate is from Dec 3, 2026.", lookups, "end_turn", expectation)
        wrong = grade("Prices are Zillow, Nov 2026.", lookups, "end_turn", expectation)

        self.assertTrue(passed(right))
        self.assertFalse(passed(wrong))

    def test_chart_checks(self) -> None:
        drawn = [{"metric": "rent"}]
        good = Expectation([], [], chart=lambda charts: (bool(charts), "ok"))
        refused = Expectation([], [], needs_lookup=False, no_chart=True)

        self.assertTrue(passed(grade("Rent rose.", [{"ok": True}], "end_turn", good, charts=drawn)))
        self.assertFalse(passed(grade("Rent rose.", [{"ok": True}], "end_turn", good, charts=[])))
        self.assertTrue(passed(grade("That city isn't covered.", [], "end_turn", refused, charts=[])))
        self.assertFalse(passed(grade("That city isn't covered.", [], "end_turn", refused, charts=drawn)))

    def test_case_ids_are_unique(self) -> None:
        ids = [case.id for case in CASES]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(ids), 20)


if __name__ == "__main__":
    unittest.main()
