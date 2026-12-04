"""The eval grader, checked offline (the live run needs an API key)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from evals import CASES, Expectation, grade, numbers_in  # noqa: E402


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

    def test_case_ids_are_unique(self) -> None:
        ids = [case.id for case in CASES]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(ids), 20)


if __name__ == "__main__":
    unittest.main()
