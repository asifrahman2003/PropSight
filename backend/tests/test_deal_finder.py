# File: backend/tests/test_deal_finder.py
# Author: Asifur Rahman
# Purpose: Tests for the Deal Finder math, including parity with the site's calculator.

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from deal_finder import (  # noqa: E402
    DEFAULT_PROPERTY_TAX_RATE,
    DEFAULT_VACANCY_PERCENT,
    DealAssumptions,
    analyze_investment,
    evaluate_market,
    find_deals,
)


def market(
    market_id: str,
    state: str,
    price: float,
    rent: float,
    vacancy: float | None = 6.0,
    tax_rate: float | None = 1.0,
    rent_growth: float = 2.0,
) -> dict:
    return {
        "id": market_id,
        "city": market_id.split("-")[0].title(),
        "state": state,
        "population": 250_000,
        "metrics": {
            "typicalHomeValue": price,
            "typicalRent": rent,
            "homeGrowthYoY": 1.0,
            "rentGrowthYoY": rent_growth,
            "vacancyRate": vacancy or 0,
            "rentBurden": 31.0,
            "rentToPriceRatio": rent * 12 / price * 100,
        },
        "propertyTaxRate": tax_rate or 0,
        "marketSpeed": {"metro": "X", "daysToPending": 30, "priceCutShare": 20, "saleToListRatio": 99},
        "dataCoverage": {
            "vacancyRate": vacancy is not None,
            "rentBurden": True,
            "marketSpeed": True,
            "propertyTax": tax_rate is not None,
        },
    }


class CalculatorParityTestCase(unittest.TestCase):
    """Expected values come from running src/utils/investment.ts on the same inputs."""

    def test_matches_frontend_calculator(self) -> None:
        cases = [
            (
                dict(purchase_price=300_000, rent_monthly=2_100, down_payment_percent=20,
                     mortgage_rate_percent=7.21, property_tax_annual=3_300,
                     insurance_annual=1_500, maintenance_percent=8, vacancy_percent=6.5),
                {"monthlyCashFlow": -235.216709127802, "capRate": 5.582,
                 "grossRentMultiplier": 11.904761904761905,
                 "cashOnCashReturn": -4.704334182556041,
                 "monthlyMortgagePayment": 1630.716709127802, "monthlyNOI": 1395.5},
            ),
            (
                # A 0% rate takes the calculator's no-interest branch.
                dict(purchase_price=150_000, rent_monthly=1_400, down_payment_percent=25,
                     mortgage_rate_percent=0, property_tax_annual=2_500,
                     insurance_annual=750, maintenance_percent=10, vacancy_percent=4),
                {"monthlyCashFlow": 620.6666666666666, "capRate": 7.465333333333334,
                 "grossRentMultiplier": 8.928571428571429,
                 "cashOnCashReturn": 19.861333333333334,
                 "monthlyMortgagePayment": 312.5, "monthlyNOI": 933.1666666666666},
            ),
        ]

        for inputs, expected in cases:
            result = analyze_investment(**inputs)

            for key, value in expected.items():
                with self.subTest(key=key, rate=inputs["mortgage_rate_percent"]):
                    self.assertAlmostEqual(result[key], value, places=6)


class EvaluateMarketTestCase(unittest.TestCase):
    def test_uses_the_markets_own_vacancy_and_tax(self) -> None:
        deal = evaluate_market(market("tampa-fl", "FL", 300_000, 2_100, vacancy=6.5, tax_rate=1.1),
                               DealAssumptions(mortgage_rate_percent=7.21, insurance_percent=0.5))

        self.assertEqual(deal["inputs"]["vacancyPercent"], 6.5)
        self.assertEqual(deal["inputs"]["propertyTaxAnnual"], 3_300)
        self.assertEqual(deal["inputs"]["insuranceAnnual"], 1_500)
        self.assertEqual(deal["estimatedInputs"], [])
        self.assertAlmostEqual(deal["results"]["monthlyCashFlow"], -235.22, places=2)

    def test_missing_data_falls_back_and_says_so(self) -> None:
        deal = evaluate_market(market("x-tx", "TX", 200_000, 1_500, vacancy=None, tax_rate=None),
                               DealAssumptions())

        self.assertEqual(deal["inputs"]["vacancyPercent"], DEFAULT_VACANCY_PERCENT)
        self.assertEqual(deal["inputs"]["propertyTaxRate"], DEFAULT_PROPERTY_TAX_RATE)
        self.assertEqual(deal["estimatedInputs"], ["vacancyPercent", "propertyTaxRate"])

    def test_highlights_follow_the_numbers(self) -> None:
        cheap = evaluate_market(market("cheap-oh", "OH", 100_000, 1_200, vacancy=4.0, rent_growth=5.0),
                                DealAssumptions(mortgage_rate_percent=6.0))
        pricey = evaluate_market(market("pricey-ca", "CA", 1_200_000, 3_500, vacancy=10.0, tax_rate=2.0),
                                 DealAssumptions(mortgage_rate_percent=6.0))
        cheap_text = " ".join(note["text"] for note in cheap["highlights"])
        pricey_text = " ".join(note["text"] for note in pricey["highlights"])

        self.assertIn("Cash flows", cheap_text)
        self.assertIn("1% rule", cheap_text)
        self.assertIn("Rents up 5.0%", cheap_text)
        self.assertIn("Tight rental market", cheap_text)
        self.assertNotIn("Cash flows", pricey_text)
        self.assertIn("Rent is only", pricey_text)
        self.assertIn("Loose rental market", pricey_text)
        self.assertIn("High property tax", pricey_text)


class FindDealsTestCase(unittest.TestCase):
    markets = [
        market("cheap-oh", "OH", 120_000, 1_300),
        market("mid-tx", "TX", 280_000, 1_900),
        market("pricey-ca", "CA", 900_000, 3_200),
        market("other-oh", "OH", 200_000, 1_500),
    ]

    def test_ranks_by_cash_on_cash_by_default(self) -> None:
        result = find_deals(self.markets, DealAssumptions())
        returns = [deal["results"]["cashOnCashReturn"] for deal in result["deals"]]

        self.assertEqual(returns, sorted(returns, reverse=True))
        self.assertEqual(result["deals"][0]["marketId"], "cheap-oh")
        self.assertEqual(result["marketsConsidered"], 4)

    def test_filters(self) -> None:
        by_price = find_deals(self.markets, DealAssumptions(), max_price=300_000)
        by_state = find_deals(self.markets, DealAssumptions(), state="oh")
        by_return = find_deals(self.markets, DealAssumptions(), min_cash_on_cash=0)

        self.assertNotIn("pricey-ca", [d["marketId"] for d in by_price["deals"]])
        self.assertEqual({d["state"] for d in by_state["deals"]}, {"OH"})
        self.assertTrue(all(d["results"]["cashOnCashReturn"] >= 0 for d in by_return["deals"]))
        self.assertEqual(by_return["matches"], len(by_return["deals"]))

    def test_sort_and_limit(self) -> None:
        result = find_deals(self.markets, DealAssumptions(), sort="cashFlow", limit=2)
        flows = [deal["results"]["monthlyCashFlow"] for deal in result["deals"]]

        self.assertEqual(len(flows), 2)
        self.assertEqual(flows, sorted(flows, reverse=True))

        with self.assertRaises(ValueError):
            find_deals(self.markets, DealAssumptions(), sort="vibes")


if __name__ == "__main__":
    unittest.main()
