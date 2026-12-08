# File: backend/analyst_tools.py
# Author: Asifur Rahman
# Purpose: The data tools the AI analyst can call, each returning compact JSON with a source and date for every figure.

"""Tools the AI analyst can call. Each wraps a function the app already uses.

Every tool returns compact JSON (to keep token costs down) that carries each
figure's source and date, so the model can cite them. Inputs come from the
model and are untrusted: each tool validates and clamps its own arguments and
raises ToolInputError with a message the model can act on.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from database import (
    fetch_economic_indicators,
    fetch_latest_backtest,
    fetch_market,
    fetch_market_history,
    fetch_markets_by_ids,
    fetch_mortgage_rate_history,
    get_data_source_status,
    search_markets,
)
from deal_finder import (
    DEFAULT_PROPERTY_TAX_RATE,
    DEFAULT_VACANCY_PERCENT,
    SORT_KEYS,
    DealAssumptions,
    analyze_investment,
    find_deals,
)
from forecasting import FORECAST_METHOD, build_forecast


class ToolInputError(ValueError):
    """The model sent arguments the tool cannot use; the message says why."""


# --- input helpers -----------------------------------------------------------


def text_arg(args: dict[str, Any], name: str, required: bool = False, max_length: int = 100) -> str | None:
    value = args.get(name)

    if value is None or value == "":
        if required:
            raise ToolInputError(f"'{name}' is required.")
        return None

    if not isinstance(value, str):
        raise ToolInputError(f"'{name}' must be a string.")

    return value.strip()[:max_length]


def number_arg(
    args: dict[str, Any],
    name: str,
    minimum: float,
    maximum: float,
    required: bool = False,
) -> float | None:
    value = args.get(name)

    if value is None:
        if required:
            raise ToolInputError(f"'{name}' is required.")
        return None

    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ToolInputError(f"'{name}' must be a number.")

    if not minimum <= value <= maximum:
        raise ToolInputError(f"'{name}' must be between {minimum:g} and {maximum:g}.")

    return float(value)


def given(value: float | None, default: float) -> float:
    """``value`` when the model provided it (including 0), else ``default``."""
    return default if value is None else value


def market_or_error(market_id: str) -> dict[str, Any]:
    market = fetch_market(market_id)

    if market is None:
        raise ToolInputError(
            f"No market with id '{market_id}'. Use search_markets to find the id "
            "(ids look like 'phoenix-az')."
        )

    return market


# --- compact views of app data -----------------------------------------------


def source_of(market: dict[str, Any], key: str) -> str | None:
    entry = market.get("provenance", {}).get(key)

    if not entry:
        return None

    observed = entry.get("observedAt") or ""

    if not observed:
        return entry["source"]

    # Census ACS figures describe a year (or five), not a month.
    if "ACS" in entry["source"]:
        year = int(observed[:4])
        return f"{entry['source']}, {year}" if "1-year" in entry["source"] else f"{entry['source']}, {year - 4}-{year}"

    return f"{entry['source']}, {observed[:7]}"


def market_summary(market: dict[str, Any]) -> dict[str, Any]:
    """The headline numbers for one market, each with its source."""
    coverage = market.get("dataCoverage", {})
    metrics = market["metrics"]

    def measured(key: str, value: Any, covered: bool = True) -> dict[str, Any] | None:
        return {"value": value, "source": source_of(market, key)} if covered else None

    return {
        "id": market["id"],
        "name": f"{market['city']}, {market['state']}",
        "population": measured("population", market["population"]),
        "typicalHomeValue": measured("typicalHomeValue", metrics["typicalHomeValue"]),
        "typicalMonthlyRent": measured("typicalRent", metrics["typicalRent"]),
        "homeValueChangeYoYPercent": measured("homeGrowthYoY", metrics["homeGrowthYoY"]),
        "rentChangeYoYPercent": measured("rentGrowthYoY", metrics["rentGrowthYoY"]),
        "annualRentToPricePercent": measured("rentToPriceRatio", metrics["rentToPriceRatio"]),
        "rentalVacancyPercent": measured(
            "vacancyRate", metrics["vacancyRate"], bool(coverage.get("vacancyRate"))
        ),
        # Median renter's rent as a share of income (ACS B25071), not the share of renters burdened.
        "medianRentToIncomePercent": measured(
            "rentBurden", metrics["rentBurden"], bool(coverage.get("rentBurden"))
        ),
        "propertyTaxRatePercent": measured(
            "propertyTaxRate", market.get("propertyTaxRate"), bool(coverage.get("propertyTax"))
        ),
    }


def market_detail(market: dict[str, Any]) -> dict[str, Any]:
    speed = market.get("marketSpeed") or {}
    has_speed = bool(market.get("dataCoverage", {}).get("marketSpeed"))

    return {
        **market_summary(market),
        "metro": market["metro"],
        "metroMarketSpeed": (
            {
                "metro": speed.get("metro"),
                "medianDaysToPending": speed.get("daysToPending"),
                "listingsWithPriceCutPercent": speed.get("priceCutShare"),
                "saleToListPercent": speed.get("saleToListRatio"),
                "source": source_of(market, "daysToPending"),
            }
            if has_speed
            else None
        ),
        "yearlyCensusHistory": [
            {k: v for k, v in entry.items() if v is not None}
            for entry in market.get("yearly", [])[-6:]
        ],
        "forecastAccuracy3Month": market.get("forecastAccuracy"),
        "dataWarnings": market.get("dataWarnings") or [],
    }


# --- tools -------------------------------------------------------------------


def state_arg(args: dict[str, Any]) -> str | None:
    state = text_arg(args, "state", max_length=2)

    if state and (len(state) != 2 or not state.isalpha()):
        raise ToolInputError("'state' must be a two-letter code such as 'FL'.")

    return state.upper() if state else None


def tool_search_markets(args: dict[str, Any]) -> dict[str, Any]:
    query = text_arg(args, "query") or ""
    state = state_arg(args)
    limit = int(given(number_arg(args, "limit", 1, 25), 5))
    markets, metadata = search_markets(query)

    if state:
        markets = [market for market in markets if market["state"] == state]

    return {
        "query": query,
        "state": state,
        "totalMatches": len(markets),
        "catalogSize": metadata["totalMarkets"],
        "markets": [market_summary(market) for market in markets[:limit]],
    }


# Metrics rank_markets can sort by: name -> (value getter, coverage flag or None).
RANKABLE = {
    "rentToIncome": (lambda m: m["metrics"]["rentBurden"], "rentBurden"),
    "rentalVacancy": (lambda m: m["metrics"]["vacancyRate"], "vacancyRate"),
    "typicalHomeValue": (lambda m: m["metrics"]["typicalHomeValue"], None),
    "typicalMonthlyRent": (lambda m: m["metrics"]["typicalRent"], None),
    "homeValueChangeYoY": (lambda m: m["metrics"]["homeGrowthYoY"], None),
    "rentChangeYoY": (lambda m: m["metrics"]["rentGrowthYoY"], None),
    "annualRentToPrice": (lambda m: m["metrics"]["rentToPriceRatio"], None),
    "propertyTaxRate": (lambda m: m.get("propertyTaxRate"), "propertyTax"),
    "population": (lambda m: m["population"], None),
    "daysToPending": (lambda m: (m.get("marketSpeed") or {}).get("daysToPending"), "marketSpeed"),
}


def tool_rank_markets(args: dict[str, Any]) -> dict[str, Any]:
    metric = text_arg(args, "metric", required=True)

    metric = {"rentBurden": "rentToIncome"}.get(metric, metric)

    if metric not in RANKABLE:
        raise ToolInputError(f"'metric' must be one of {sorted(RANKABLE)}.")

    order = text_arg(args, "order") or "highest"

    if order not in ("highest", "lowest"):
        raise ToolInputError("'order' must be 'highest' or 'lowest'.")

    state = state_arg(args)
    limit = int(given(number_arg(args, "limit", 1, 25), 10))
    min_population = given(number_arg(args, "min_population", 0, 20_000_000), 0)
    value_of, coverage_key = RANKABLE[metric]
    markets = [
        market
        for market in search_markets("")[0]
        if (state is None or market["state"] == state)
        and market["population"] >= min_population
        and (coverage_key is None or market.get("dataCoverage", {}).get(coverage_key))
        and value_of(market) is not None
    ]
    markets.sort(key=value_of, reverse=order == "highest")

    return {
        "metric": metric,
        "order": order,
        "state": state,
        "marketsRanked": len(markets),
        "markets": [
            {**market_summary(market), "rankedValue": value_of(market)}
            for market in markets[:limit]
        ],
    }


def tool_get_market(args: dict[str, Any]) -> dict[str, Any]:
    return market_detail(market_or_error(text_arg(args, "market_id", required=True)))


def tool_compare_markets(args: dict[str, Any]) -> dict[str, Any]:
    ids = args.get("market_ids")

    if not isinstance(ids, list) or not 2 <= len(ids) <= 4 or not all(isinstance(i, str) for i in ids):
        raise ToolInputError("'market_ids' must be a list of 2 to 4 market id strings.")

    markets = fetch_markets_by_ids(ids)
    missing = sorted(set(ids) - {market["id"] for market in markets})

    if missing:
        raise ToolInputError(f"Unknown market ids: {missing}. Use search_markets to find ids.")

    return {"markets": [market_summary(market) for market in markets]}


def latest_mortgage_rate() -> dict[str, Any] | None:
    return fetch_economic_indicators().get("mortgageRate30")


def tool_find_deals(args: dict[str, Any]) -> dict[str, Any]:
    sort = text_arg(args, "sort") or "cashOnCash"

    if sort not in SORT_KEYS:
        raise ToolInputError(f"'sort' must be one of {sorted(SORT_KEYS)}.")

    rate = number_arg(args, "mortgage_rate_percent", 0, 20)
    latest = latest_mortgage_rate()
    rate_source = "given by user"

    if rate is None:
        rate = latest["value"] if latest else DealAssumptions.mortgage_rate_percent
        rate_source = f"{latest['source']}, week of {latest['observedAt']}" if latest else "default"

    state = state_arg(args)
    assumptions = DealAssumptions(
        down_payment_percent=given(number_arg(args, "down_payment_percent", 3, 100), 20.0),
        mortgage_rate_percent=rate,
    )
    markets = search_markets("")[0]
    result = find_deals(
        markets,
        assumptions,
        max_price=number_arg(args, "max_price", 10_000, 100_000_000),
        min_cash_on_cash=number_arg(args, "min_cash_on_cash_percent", -100, 100),
        state=state,
        sort=sort,
        limit=int(given(number_arg(args, "limit", 1, 10), 5)),
    )

    return {
        "assumptions": {**result["assumptions"], "mortgageRateSource": rate_source,
                        "note": "Typical home bought at typical price, rented at typical rent (Zillow); "
                                "city's own Census vacancy and property tax; 30-year fixed; "
                                "cash needed is the down payment only."},
        # Where (and when) the prices, rents and city costs come from, so the
        # answer cites the data's own month, not the mortgage rate's week.
        "dataSources": {
            "prices": source_of(markets[0], "typicalHomeValue") if markets else None,
            "rents": source_of(markets[0], "typicalRent") if markets else None,
            "vacancy": source_of(markets[0], "vacancyRate") if markets else None,
            "propertyTax": source_of(markets[0], "propertyTaxRate") if markets else None,
        },
        "marketsConsidered": result["marketsConsidered"],
        "matches": result["matches"],
        "cashFlowPositive": result["cashFlowPositive"],
        "deals": [
            {
                "id": deal["marketId"],
                "name": f"{deal['city']}, {deal['state']}",
                "price": deal["inputs"]["purchasePrice"],
                "monthlyRent": deal["inputs"]["rentMonthly"],
                "vacancyPercent": deal["inputs"]["vacancyPercent"],
                "propertyTaxRatePercent": deal["inputs"]["propertyTaxRate"],
                "estimatedInputs": deal["estimatedInputs"],
                "monthlyCashFlow": deal["results"]["monthlyCashFlow"],
                "cashOnCashPercent": deal["results"]["cashOnCashReturn"],
                "capRatePercent": deal["results"]["capRate"],
                "cashNeeded": deal["results"]["downPayment"],
                "highlights": [note["text"] for note in deal["highlights"]],
            }
            for deal in result["deals"]
        ],
    }


def tool_run_investment_scenario(args: dict[str, Any]) -> dict[str, Any]:
    price = number_arg(args, "purchase_price", 10_000, 100_000_000, required=True)
    rent = number_arg(args, "monthly_rent", 100, 1_000_000, required=True)
    rate = number_arg(args, "mortgage_rate_percent", 0, 20)
    latest = latest_mortgage_rate()

    if rate is None:
        rate = latest["value"] if latest else DealAssumptions.mortgage_rate_percent

    inputs = {
        "purchase_price": price,
        "rent_monthly": rent,
        "down_payment_percent": given(number_arg(args, "down_payment_percent", 0, 100), 20.0),
        "mortgage_rate_percent": rate,
        "property_tax_annual": given(number_arg(args, "annual_property_tax", 0, 10_000_000), price * DEFAULT_PROPERTY_TAX_RATE / 100),
        "insurance_annual": given(number_arg(args, "annual_insurance", 0, 10_000_000), price * DealAssumptions.insurance_percent / 100),
        "maintenance_percent": given(number_arg(args, "maintenance_percent", 0, 50), DealAssumptions.maintenance_percent),
        "vacancy_percent": given(number_arg(args, "vacancy_percent", 0, 50), DEFAULT_VACANCY_PERCENT),
    }
    results = analyze_investment(**inputs)

    return {
        "inputs": {key: round(value, 2) for key, value in inputs.items()},
        "results": {key: round(value, 2) for key, value in results.items()},
        "method": "Same formulas as the PropSight calculator; 30-year fixed loan.",
    }


def tool_get_forecast(args: dict[str, Any]) -> dict[str, Any]:
    market = market_or_error(text_arg(args, "market_id", required=True))
    months = int(given(number_arg(args, "months", 1, 12), 3))
    forecast = build_forecast(market, horizon_months=months)
    backtest = fetch_latest_backtest()

    return {
        "market": f"{market['city']}, {market['state']}",
        "method": FORECAST_METHOD,
        "basedOnDataThrough": (forecast.get("generatedFrom") or {}).get("endMonth"),
        "projection": [
            {"month": point["month"], "homeValue": point["homeValue"], "monthlyRent": point["rent"]}
            for point in forecast["projection"]
        ],
        "accuracy": {
            "thisMarketAverage3MonthMissPercent": market.get("forecastAccuracy"),
            "allMarketsAverage3MonthMissPercent": (
                {metric: values["3"]["all"]["mape"] for metric, values in backtest["metrics"].items()}
                if backtest
                else None
            ),
            "naiveNoChangeAverage3MonthMissPercent": (
                {metric: values["3"]["all"]["naiveMape"] for metric, values in backtest["metrics"].items()}
                if backtest
                else None
            ),
            "backtestPeriod": f"{backtest['start']} to {backtest['end']}" if backtest else None,
        },
    }


def tool_get_mortgage_rate(args: dict[str, Any]) -> dict[str, Any]:
    latest = latest_mortgage_rate()

    if latest is None:
        return {"available": False, "note": "No mortgage rate has been loaded yet."}

    return {
        "thirtyYearFixedPercent": latest["value"],
        "weekOf": latest["observedAt"],
        "source": latest["source"],
    }


def tool_get_data_status(args: dict[str, Any]) -> dict[str, Any]:
    status = get_data_source_status()
    run = status.get("lastSuccessfulRun") or {}

    return {
        "marketsInCatalog": status["catalog"]["markets"],
        "lastSuccessfulRefresh": run.get("finishedAt"),
        "sources": [
            {key: source.get(key) for key in ("source", "metric", "latestMonth", "regions")}
            for source in (run.get("summary") or {}).get("sources", [])
        ],
    }


# Measures chart_history can draw: name -> (label, unit).
CHART_METRICS = {
    "homeValue": ("Typical home value", "usd"),
    "rent": ("Typical monthly rent", "usd"),
    "rentToPrice": ("Annual rent-to-price", "percent"),
    "mortgageRate": ("30-year fixed mortgage rate", "percent"),
}
CHART_SOURCES = {
    "homeValue": "Zillow Home Value Index (ZHVI)",
    "rent": "Zillow Observed Rent Index (ZORI)",
    "rentToPrice": "Zillow ZORI rent x 12 / ZHVI home value",
    "mortgageRate": "Freddie Mac PMMS, monthly average of weekly rates",
}
MAX_CHART_MARKETS = 4


def series_summary(name: str, values: dict[str, float]) -> dict[str, Any]:
    """What the model needs to describe one line: its ends, change and extremes."""
    months = sorted(values)
    first, last = months[0], months[-1]
    high = max(months, key=lambda month: values[month])
    low = min(months, key=lambda month: values[month])
    start = values[first]

    return {
        "name": name,
        "start": {"month": first, "value": values[first]},
        "latest": {"month": last, "value": values[last]},
        # Percent change for prices and rents; percentage points for rates.
        "changePercent": round((values[last] - start) / start * 100, 1) if start else None,
        "changePoints": round(values[last] - start, 2),
        "high": {"month": high, "value": values[high]},
        "low": {"month": low, "value": values[low]},
    }


def tool_chart_history(args: dict[str, Any]) -> dict[str, Any]:
    """Draw a history chart. The full monthly data goes to the browser only
    (under "_chart", which run_tool strips); the model gets a summary, so a
    long history costs a few dozen tokens instead of thousands, and every
    plotted point comes straight from the database rather than the model."""
    metric = text_arg(args, "metric", required=True)

    if metric not in CHART_METRICS:
        raise ToolInputError(f"'metric' must be one of {sorted(CHART_METRICS)}.")

    this_year = datetime.now(UTC).year
    earliest = 1971 if metric == "mortgageRate" else 2000
    start_year = int(given(number_arg(args, "start_year", earliest, this_year), 2015))
    since = f"{start_year:04d}-01"
    label, unit = CHART_METRICS[metric]
    lines: list[tuple[str, str, dict[str, float]]] = []  # (key, name, month -> value)

    if metric == "mortgageRate":
        rates = {p["month"]: p["value"] for p in fetch_mortgage_rate_history() if p["month"] >= since}
        lines.append(("mortgageRate", "30-year fixed", rates))
    else:
        ids = args.get("market_ids")

        if (
            not isinstance(ids, list)
            or not 1 <= len(ids) <= MAX_CHART_MARKETS
            or not all(isinstance(i, str) for i in ids)
        ):
            raise ToolInputError(f"'market_ids' must be a list of 1 to {MAX_CHART_MARKETS} market id strings.")

        ids = list(dict.fromkeys(ids))  # drop repeats, keep order
        names = {m["id"]: f"{m['city']}, {m['state']}" for m in fetch_markets_by_ids(ids)}
        missing = [i for i in ids if i not in names]

        if missing:
            raise ToolInputError(f"Unknown market ids: {missing}. Use search_markets to find ids.")

        for market_id in ids:
            history = fetch_market_history(market_id) or {}
            homes = {p["month"]: p["value"] for p in history.get("homeValue", [])}
            rents = {p["month"]: p["value"] for p in history.get("rent", [])}

            if metric == "homeValue":
                values = homes
            elif metric == "rent":
                values = rents
            else:  # annual rent as a share of price, for months with both
                values = {m: round(rents[m] * 12 / homes[m] * 100, 2) for m in rents if homes.get(m)}

            lines.append((market_id, names[market_id], {m: v for m, v in values.items() if m >= since}))

    empty = [name for _, name, values in lines if not values]

    if empty:
        hint = " Zillow rent history starts in 2015." if metric in ("rent", "rentToPrice") else ""
        raise ToolInputError(f"No {label.lower()} data since {start_year} for {', '.join(empty)}.{hint}")

    months = sorted({month for _, _, values in lines for month in values})
    chart = {
        "title": f"{label} since {months[0][:4]}",
        "metric": metric,
        "unit": unit,
        "source": CHART_SOURCES[metric],
        "series": [{"key": key, "name": name} for key, name, _ in lines],
        "points": [{"month": month, **{key: values.get(month) for key, _, values in lines}} for month in months],
    }

    return {
        "chart": {"title": chart["title"], "unit": unit, "months": len(months), "from": months[0], "to": months[-1],
                  "source": CHART_SOURCES[metric]},
        "series": [series_summary(name, values) for _, name, values in lines],
        "note": "The chart is shown to the user with your answer. Describe the trend briefly using these "
                "figures; don't list monthly values.",
        "_chart": chart,
    }


# --- registry ----------------------------------------------------------------

MARKET_ID = {"type": "string", "description": "Market id from search_markets, e.g. 'phoenix-az'."}

STATE = {"type": "string", "description": "Two-letter state code, e.g. 'FL'."}

TOOLS: list[dict[str, Any]] = [
    {
        "name": "search_markets",
        "description": "Find specific markets in PropSight's catalog (342 U.S. cities of 100,000+ "
        "people) by city, metro, or county name, optionally within one state. Returns ids and "
        "headline numbers. To list, rank, or filter many cities (e.g. all of a state's cities by "
        "rent-to-income), use rank_markets instead: it covers every city in one call.",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Name to search for, e.g. 'phoenix'. May be empty."},
                "state": STATE,
                "limit": {"type": "integer", "description": "Max results, 1-25 (default 5)."},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "rank_markets",
        "description": "Rank every catalog city, or every city in one state, by a metric, e.g. "
        "'Florida cities with the highest rent-to-income' or 'lowest rental vacancy nationwide'. One "
        "call covers all 342 cities. Returns headline numbers with sources for each.",
        "input_schema": {
            "type": "object",
            "properties": {
                "metric": {"type": "string", "enum": sorted(RANKABLE)},
                "order": {"type": "string", "enum": ["highest", "lowest"], "description": "Default highest."},
                "state": STATE,
                "min_population": {"type": "number", "description": "Only cities at least this large."},
                "limit": {"type": "integer", "description": "1-25 (default 10)."},
            },
            "required": ["metric"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_market",
        "description": "Full detail for one market: prices, rents, growth, rental vacancy, rent-to-income "
                       "(median gross rent, including utilities, as a percentage of renter household income; "
                       "over 30% means the median renter household is "
                       "cost-burdened), "
        "property tax, metro market speed (days to pending, price cuts, sale-to-list), yearly Census "
        "history, forecast accuracy, and data warnings, each with its source.",
        "input_schema": {
            "type": "object",
            "properties": {"market_id": MARKET_ID},
            "required": ["market_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "compare_markets",
        "description": "Headline numbers for 2-4 markets side by side.",
        "input_schema": {
            "type": "object",
            "properties": {
                "market_ids": {"type": "array", "items": MARKET_ID, "description": "2 to 4 market ids."}
            },
            "required": ["market_ids"],
            "additionalProperties": False,
        },
    },
    {
        "name": "find_deals",
        "description": "Rank all markets by modeled rental returns for buying a typical home there: "
        "monthly cash flow, cash-on-cash return, cap rate, cash needed. Uses each city's real vacancy "
        "and property tax. Omit mortgage_rate_percent to use this week's 30-year average. Also returns "
        "the assumptions used, including the mortgage rate with its source and date, how many markets "
        "were considered, and how many are cash-flow positive.",
        "input_schema": {
            "type": "object",
            "properties": {
                "max_price": {"type": "number", "description": "Highest typical home price to include."},
                "down_payment_percent": {"type": "number", "description": "Default 20."},
                "mortgage_rate_percent": {"type": "number", "description": "Default: latest 30-year average."},
                "min_cash_on_cash_percent": {"type": "number", "description": "Only deals at or above this return."},
                "state": STATE,
                "sort": {"type": "string", "enum": sorted(SORT_KEYS), "description": "Default cashOnCash."},
                "limit": {"type": "integer", "description": "1-10 (default 5)."},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "run_investment_scenario",
        "description": "Model one specific property: monthly cash flow, cap rate, cash-on-cash return, "
        "mortgage payment. Omitted costs default to: 20% down, latest 30-year rate, 1.1% property tax, "
        "0.5% insurance, 8% maintenance, 5% vacancy. Prefer the city's own tax and vacancy from get_market.",
        "input_schema": {
            "type": "object",
            "properties": {
                "purchase_price": {"type": "number"},
                "monthly_rent": {"type": "number"},
                "down_payment_percent": {"type": "number"},
                "mortgage_rate_percent": {"type": "number"},
                "annual_property_tax": {"type": "number", "description": "Dollars per year."},
                "annual_insurance": {"type": "number", "description": "Dollars per year."},
                "maintenance_percent": {"type": "number", "description": "Percent of rent."},
                "vacancy_percent": {"type": "number", "description": "Percent of rent lost to vacancy."},
            },
            "required": ["purchase_price", "monthly_rent"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_forecast",
        "description": "Short-term home value and rent forecast for a market, with how accurate the method "
        "has been when replayed on history (this market and all markets, versus a naive no-change guess).",
        "input_schema": {
            "type": "object",
            "properties": {
                "market_id": MARKET_ID,
                "months": {"type": "integer", "description": "1-12 (default 3)."},
            },
            "required": ["market_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_mortgage_rate",
        "description": "This week's average 30-year fixed mortgage rate (Freddie Mac PMMS).",
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "get_data_status",
        "description": "When PropSight's data was last refreshed and how recent each source is.",
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "chart_history",
        "description": "Draw a monthly line chart, shown to the user with your answer, of how a measure "
        "changed over time: typical home value (since 2000), typical rent or annual rent-to-price (since "
        "2015) for 1-4 markets, or the 30-year mortgage rate (since 1971; no markets). Use it when the user "
        "asks for a chart or about a trend over years. Returns each line's start, latest, change, high and "
        "low with months, not the monthly values.",
        "input_schema": {
            "type": "object",
            "properties": {
                "metric": {"type": "string", "enum": sorted(CHART_METRICS)},
                "market_ids": {"type": "array", "items": MARKET_ID,
                               "description": "1 to 4 market ids. Leave out for mortgageRate."},
                "start_year": {"type": "integer", "description": "First year to show (default 2015)."},
            },
            "required": ["metric"],
            "additionalProperties": False,
        },
    },
]

HANDLERS: dict[str, Callable[[dict[str, Any]], dict[str, Any]]] = {
    "search_markets": tool_search_markets,
    "rank_markets": tool_rank_markets,
    "get_market": tool_get_market,
    "compare_markets": tool_compare_markets,
    "find_deals": tool_find_deals,
    "run_investment_scenario": tool_run_investment_scenario,
    "get_forecast": tool_get_forecast,
    "get_mortgage_rate": tool_get_mortgage_rate,
    "get_data_status": tool_get_data_status,
    "chart_history": tool_chart_history,
}

# Short labels the chat UI shows while a tool runs.
LABELS = {
    "search_markets": "Searching markets",
    "rank_markets": "Ranking cities",
    "get_market": "Reading market data",
    "compare_markets": "Comparing markets",
    "find_deals": "Ranking deals",
    "run_investment_scenario": "Running the numbers",
    "get_forecast": "Checking the forecast",
    "get_mortgage_rate": "Checking mortgage rates",
    "get_data_status": "Checking data freshness",
    "chart_history": "Drawing a chart",
}


def run_tool_with_chart(name: str, args: Any) -> tuple[str, bool, dict[str, Any] | None]:
    """Run a tool; return (JSON result for the model, is_error, chart for the browser).

    A tool that draws a chart puts it under "_chart". It is taken out here, so
    the model only ever sees the summary, and the chart goes to the browser.
    """
    handler = HANDLERS.get(name)

    if handler is None:
        return json.dumps({"error": f"Unknown tool '{name}'."}), True, None

    if not isinstance(args, dict):
        return json.dumps({"error": "Tool input must be a JSON object."}), True, None

    try:
        result = handler(args)
    except ToolInputError as error:
        return json.dumps({"error": str(error)}), True, None

    chart = result.pop("_chart", None)
    return json.dumps(result, separators=(",", ":"), default=str), False, chart


def run_tool(name: str, args: Any) -> tuple[str, bool]:
    """Run a tool; return (JSON result, is_error). Errors go back to the model."""
    content, is_error, _ = run_tool_with_chart(name, args)
    return content, is_error
