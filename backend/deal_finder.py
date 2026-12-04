# File: backend/deal_finder.py
# Author: Asifur Rahman
# Purpose: Deal Finder: models buying and renting a typical home in every city and ranks the results.

"""Rank markets by how a typical rental property there would perform.

Each market is modeled as buying a typical home (Zillow ZHVI) and renting it
at the typical rent (Zillow ZORI), financed with a 30-year fixed mortgage.
Market-specific costs come from real data where available: the city's rental
vacancy rate and effective property tax rate (Census ACS). The math mirrors
``src/utils/investment.ts`` exactly, so a deal opened in the calculator shows
the same numbers.

ZORI covers all rental units, including apartments, so a single-family home
may rent for more than the typical rent; results are a screen, not an
appraisal.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

LOAN_TERM_MONTHS = 360

# Used only when a market has no data of its own; results say when.
DEFAULT_VACANCY_PERCENT = 5.0
DEFAULT_PROPERTY_TAX_RATE = 1.1

SORT_KEYS = {
    "cashOnCash": "cashOnCashReturn",
    "cashFlow": "monthlyCashFlow",
    "capRate": "capRate",
}


@dataclass(frozen=True)
class DealAssumptions:
    down_payment_percent: float = 20.0
    mortgage_rate_percent: float = 7.0
    insurance_percent: float = 0.5  # of purchase price per year
    maintenance_percent: float = 8.0  # of monthly rent


def analyze_investment(
    purchase_price: float,
    rent_monthly: float,
    down_payment_percent: float,
    mortgage_rate_percent: float,
    property_tax_annual: float,
    insurance_annual: float,
    maintenance_percent: float,
    vacancy_percent: float,
) -> dict[str, float]:
    """Same formulas as calculateInvestment() in src/utils/investment.ts."""
    down_payment = purchase_price * down_payment_percent / 100
    loan_amount = purchase_price - down_payment
    monthly_rate = mortgage_rate_percent / 100 / 12

    if monthly_rate == 0:
        mortgage = loan_amount / LOAN_TERM_MONTHS
    else:
        growth = (1 + monthly_rate) ** LOAN_TERM_MONTHS
        mortgage = loan_amount * monthly_rate * growth / (growth - 1)

    effective_rent = rent_monthly * (1 - vacancy_percent / 100)
    maintenance = rent_monthly * maintenance_percent / 100
    noi = effective_rent - maintenance - property_tax_annual / 12 - insurance_annual / 12
    cash_flow = noi - mortgage

    return {
        "monthlyCashFlow": cash_flow,
        "capRate": noi * 12 * 100 / purchase_price,
        "grossRentMultiplier": purchase_price / (rent_monthly * 12),
        "cashOnCashReturn": cash_flow * 12 * 100 / down_payment if down_payment > 0 else 0.0,
        "monthlyMortgagePayment": mortgage,
        "monthlyNOI": noi,
        "downPayment": down_payment,
    }


def evaluate_market(market: dict[str, Any], assumptions: DealAssumptions) -> dict[str, Any]:
    coverage = market.get("dataCoverage", {})
    price = float(market["metrics"]["typicalHomeValue"])
    rent = float(market["metrics"]["typicalRent"])
    has_vacancy = bool(coverage.get("vacancyRate"))
    has_tax = bool(coverage.get("propertyTax"))
    vacancy = float(market["metrics"]["vacancyRate"]) if has_vacancy else DEFAULT_VACANCY_PERCENT
    tax_rate = float(market["propertyTaxRate"]) if has_tax else DEFAULT_PROPERTY_TAX_RATE

    inputs = {
        "purchasePrice": round(price),
        "rentMonthly": round(rent),
        "downPaymentPercent": assumptions.down_payment_percent,
        "mortgageRatePercent": assumptions.mortgage_rate_percent,
        "propertyTaxAnnual": round(price * tax_rate / 100),
        "insuranceAnnual": round(price * assumptions.insurance_percent / 100),
        "maintenancePercent": assumptions.maintenance_percent,
        "vacancyPercent": round(vacancy, 2),
        "propertyTaxRate": tax_rate,
    }
    outputs = analyze_investment(
        purchase_price=inputs["purchasePrice"],
        rent_monthly=inputs["rentMonthly"],
        down_payment_percent=inputs["downPaymentPercent"],
        mortgage_rate_percent=inputs["mortgageRatePercent"],
        property_tax_annual=inputs["propertyTaxAnnual"],
        insurance_annual=inputs["insuranceAnnual"],
        maintenance_percent=inputs["maintenancePercent"],
        vacancy_percent=inputs["vacancyPercent"],
    )

    return {
        "marketId": market["id"],
        "city": market["city"],
        "state": market["state"],
        "inputs": inputs,
        "estimatedInputs": [
            name
            for name, measured in (("vacancyPercent", has_vacancy), ("propertyTaxRate", has_tax))
            if not measured
        ],
        "results": {key: round(value, 2) for key, value in outputs.items()},
        "context": {
            "rentToPriceMonthlyPercent": round(rent / price * 100, 2),
            "rentGrowthYoY": market["metrics"]["rentGrowthYoY"],
            "homeGrowthYoY": market["metrics"]["homeGrowthYoY"],
            "rentBurden": market["metrics"]["rentBurden"] if coverage.get("rentBurden") else None,
            "daysToPending": (
                market.get("marketSpeed", {}).get("daysToPending")
                if coverage.get("marketSpeed")
                else None
            ),
            "population": market["population"],
        },
        "highlights": highlights(market, inputs, outputs, has_vacancy),
    }


def highlights(
    market: dict[str, Any],
    inputs: dict[str, Any],
    outputs: dict[str, float],
    has_vacancy: bool,
) -> list[dict[str, str]]:
    """Plain-language reasons, each tied to a number shown elsewhere."""
    notes: list[dict[str, str]] = []
    metrics = market["metrics"]
    rent_ratio = inputs["rentMonthly"] / inputs["purchasePrice"] * 100

    if outputs["monthlyCashFlow"] >= 0:
        notes.append({"tone": "positive", "text": "Cash flows at these assumptions"})

    if rent_ratio >= 1.0:
        notes.append({"tone": "positive", "text": f"Meets the 1% rule ({rent_ratio:.2f}% of price per month)"})
    elif rent_ratio < 0.5:
        notes.append({"tone": "caution", "text": f"Rent is only {rent_ratio:.2f}% of price per month"})

    if metrics["rentGrowthYoY"] >= 4:
        notes.append({"tone": "positive", "text": f"Rents up {metrics['rentGrowthYoY']:.1f}% year over year"})
    elif metrics["rentGrowthYoY"] < 0:
        notes.append({"tone": "caution", "text": f"Rents down {abs(metrics['rentGrowthYoY']):.1f}% year over year"})

    if has_vacancy and inputs["vacancyPercent"] <= 5:
        notes.append({"tone": "positive", "text": f"Tight rental market ({inputs['vacancyPercent']:.1f}% vacancy)"})
    elif has_vacancy and inputs["vacancyPercent"] >= 9:
        notes.append({"tone": "caution", "text": f"Loose rental market ({inputs['vacancyPercent']:.1f}% vacancy)"})

    if inputs["propertyTaxRate"] >= 1.8:
        notes.append({"tone": "caution", "text": f"High property tax ({inputs['propertyTaxRate']:.2f}% of value)"})

    if market.get("dataWarnings"):
        notes.append({"tone": "caution", "text": "Unusual data; see market page"})

    return notes


def find_deals(
    markets: list[dict[str, Any]],
    assumptions: DealAssumptions,
    max_price: float | None = None,
    min_cash_on_cash: float | None = None,
    state: str | None = None,
    sort: str = "cashOnCash",
    limit: int = 25,
) -> dict[str, Any]:
    if sort not in SORT_KEYS:
        raise ValueError(f"sort must be one of {sorted(SORT_KEYS)}")

    candidates = [
        market
        for market in markets
        if (max_price is None or market["metrics"]["typicalHomeValue"] <= max_price)
        and (state is None or market["state"].upper() == state.upper())
        and market["metrics"]["typicalHomeValue"] > 0
        and market["metrics"]["typicalRent"] > 0
    ]
    evaluated = [evaluate_market(market, assumptions) for market in candidates]

    if min_cash_on_cash is not None:
        evaluated = [
            deal for deal in evaluated if deal["results"]["cashOnCashReturn"] >= min_cash_on_cash
        ]

    sort_key = SORT_KEYS[sort]
    evaluated.sort(key=lambda deal: deal["results"][sort_key], reverse=True)

    return {
        "assumptions": asdict(assumptions),
        "filters": {
            "maxPrice": max_price,
            "minCashOnCash": min_cash_on_cash,
            "state": state.upper() if state else None,
            "sort": sort,
        },
        "marketsConsidered": len(candidates),
        "matches": len(evaluated),
        "cashFlowPositive": sum(1 for deal in evaluated if deal["results"]["monthlyCashFlow"] >= 0),
        "deals": evaluated[:limit],
    }
