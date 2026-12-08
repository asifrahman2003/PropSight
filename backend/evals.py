# File: backend/evals.py
# Author: Asifur Rahman
# Purpose: Evaluation suite for the AI analyst: asks real questions and grades the answers against the database.

"""Evals for the AI analyst: real questions, graded against the database.

    npm run eval:analyst                (needs ANTHROPIC_API_KEY; about $0.03)
    npm run eval:analyst -- --only rent-phoenix,offtopic-poem

Each case asks the live analyst a question and grades the answer with code,
not another model:

  numbers   the right figure appears (within rounding), computed from the
            database at run time, so the expectations follow weekly refreshes
  mentions  required words appear (a city, a source such as "Zillow")
  lookups   the answer used at least one successful data lookup (grounding)
  dates     every month the answer cites appears in its lookups' data
  charts    a requested chart shows the right measure, places and years, and
            every plotted point equals the database (read here independently)
  declines  for trick questions: no invented figures, no data tools called

Results are printed and saved to backend/eval_results/latest.json.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from analyst import MODEL, agent_available, run_analyst
from analyst_tools import run_tool
from database import (
    fetch_economic_indicators,
    fetch_market,
    fetch_market_history,
    fetch_mortgage_rate_history,
    search_markets,
)
from deal_finder import DealAssumptions, find_deals

RESULTS_DIR = Path(__file__).resolve().parent / "eval_results"

# Expected figure: (value, absolute tolerance). Percentages are usually
# rounded to one decimal, dollars to the nearest dollar.
Number = tuple[float, float]


@dataclass
class Expectation:
    numbers: list[Number] = field(default_factory=list)
    # Each entry passes if ANY of its alternatives appears (case-insensitive).
    mentions: list[tuple[str, ...]] = field(default_factory=list)
    needs_lookup: bool = True
    # Trick questions: must not call data tools or state dollar figures.
    declines: bool = False
    # Every dollar figure must come from the lookups (e.g. for a city that
    # doesn't exist, suggesting a real one with its looked-up rent is fine).
    no_figures: bool = False
    # Checks the charts the answer drew: returns (passed, detail).
    chart: Callable[[list[dict[str, Any]]], tuple[bool, str]] | None = None
    # A chart request that can't be met must not draw one.
    no_chart: bool = False


@dataclass
class Case:
    id: str
    category: str
    # One question, or several for a multi-turn conversation (graded on the last).
    turns: list[str]
    expect: Callable[[], Expectation]


# Helpers that read the truth from the database --------------------------------


def market(market_id: str) -> dict[str, Any]:
    found = fetch_market(market_id)
    if found is None:
        raise LookupError(f"Eval needs market {market_id}, which is not in the catalog.")
    return found


def top_by(metric: str, state: str | None = None) -> dict[str, Any]:
    markets = [m for m in search_markets("")[0] if state is None or m["state"] == state]
    return max(markets, key=lambda m: m["metrics"][metric])


def deals(down_payment: float, sort: str = "cashFlow") -> dict[str, Any]:
    rate = fetch_economic_indicators()["mortgageRate30"]["value"]
    return find_deals(
        search_markets("")[0],
        DealAssumptions(down_payment_percent=down_payment, mortgage_rate_percent=rate),
        sort=sort,
        limit=5,
    )


def dollars(value: float) -> Number:
    return (round(value), 1.0)


def pct(value: float, places: int = 1) -> Number:
    return (round(value, places), 0.051 if places == 1 else 0.0051)


def history(market_id: str, metric: str, start_year: int) -> dict[str, float]:
    """Monthly values straight from the database, for checking charts."""
    since = f"{start_year}-01"
    if metric == "mortgageRate":
        points = fetch_mortgage_rate_history()
    else:
        points = (fetch_market_history(market_id) or {}).get(metric, [])
    return {p["month"]: p["value"] for p in points if p["month"] >= since}


def latest(market_id: str, metric: str) -> float:
    values = history(market_id, metric, 2000)
    return values[max(values)]


def change_since(market_id: str, metric: str, start_year: int) -> float:
    values = history(market_id, metric, start_year)
    first, last = values[min(values)], values[max(values)]
    return (last - first) / first * 100


def chart_of(metric: str, market_ids: list[str], start_year: int):
    """A check that the answer drew this chart, with the database's values."""
    keys = market_ids or ["mortgageRate"]

    def check(charts: list[dict[str, Any]]) -> tuple[bool, str]:
        chart = next((c for c in reversed(charts) if c.get("metric") == metric), None)
        if chart is None:
            return False, f"no {metric} chart" + (f" (drew {[c.get('metric') for c in charts]})" if charts else "")
        drawn = [series["key"] for series in chart["series"]]
        if sorted(drawn) != sorted(keys):
            return False, f"lines {drawn}, expected {keys}"
        first_year = int(chart["points"][0]["month"][:4])
        if first_year != start_year:
            return False, f"starts {first_year}, expected {start_year}"
        for key in keys:
            plotted = {p["month"]: p[key] for p in chart["points"] if p.get(key) is not None}
            truth = history(key, metric, start_year)
            if plotted != truth:
                wrong = sorted(set(plotted.items()) ^ set(truth.items()))[:2]
                return False, f"{key} differs from the database: {wrong}"
        return True, f"{len(chart['points'])} months match"

    return check


ZILLOW = ("zillow", "zhvi", "zori")
CENSUS = ("census", "acs")
FREDDIE = ("freddie", "pmms")

CASES: list[Case] = [
    # Single facts, one market
    Case("home-value-phoenix", "fact", ["What's the typical home value in Phoenix, AZ right now?"],
         lambda: Expectation([dollars(market("phoenix-az")["metrics"]["typicalHomeValue"])], [("phoenix",), ZILLOW])),
    Case("rent-chicago", "fact", ["What's the typical monthly rent in Chicago?"],
         lambda: Expectation([dollars(market("chicago-il")["metrics"]["typicalRent"])], [("chicago",), ZILLOW])),
    Case("rent-burden-gainesville", "fact", ["How rent-burdened are renters in Gainesville, Florida?"],
         lambda: Expectation([pct(market("gainesville-fl")["metrics"]["rentBurden"])], [("gainesville",), CENSUS])),
    Case("vacancy-austin", "fact", ["What's the rental vacancy rate in Austin, TX?"],
         lambda: Expectation([pct(market("austin-tx")["metrics"]["vacancyRate"])], [("austin",), CENSUS])),
    Case("population-miami", "fact", ["What's the population of Miami, FL?"],
         lambda: Expectation([(market("miami-fl")["population"], market("miami-fl")["population"] * 0.005)], [("miami",), CENSUS])),
    Case("growth-dallas", "fact", ["How much have home values in Dallas changed over the past year?"],
         lambda: Expectation([pct(abs(market("dallas-tx")["metrics"]["homeGrowthYoY"]))], [("dallas",), ZILLOW])),
    Case("tax-cleveland", "fact", ["What's the effective property tax rate in Cleveland, Ohio?"],
         lambda: Expectation([pct(market("cleveland-oh")["propertyTaxRate"], 2)], [("cleveland",), CENSUS])),
    Case("days-to-pending-chicago", "fact", ["How fast do homes go under contract around Chicago? Days to pending, please."],
         lambda: Expectation([(market("chicago-il")["marketSpeed"]["daysToPending"], 1.0)],
             # "Under contract" is what pending means; either wording is right.
             [("pending", "under contract"), ("zillow",)])),
    # Rankings and screens across markets
    Case("burden-top-florida", "ranking", ["Which Florida city in PropSight has the highest rent burden?"],
         lambda: Expectation(
             [pct(top_by("rentBurden", "FL")["metrics"]["rentBurden"])],
             [(top_by("rentBurden", "FL")["city"].lower(),), CENSUS])),
    Case("yield-top-texas", "ranking", ["Which Texas city has the highest rent-to-price ratio?"],
         lambda: Expectation(
             [pct(top_by("rentToPriceRatio", "TX")["metrics"]["rentToPriceRatio"])],
             [(top_by("rentToPriceRatio", "TX")["city"].lower(),)])),
    Case("deals-count", "screen", ["With 20% down at today's mortgage rate, how many PropSight cities are cash-flow positive?"],
         lambda: Expectation([(deals(20)["cashFlowPositive"], 0.0)], [FREDDIE])),
    Case("deals-top", "screen", ["Which city has the best monthly cash flow with 25% down?"],
         lambda: Expectation(
             [dollars(deals(25)["deals"][0]["results"]["monthlyCashFlow"])],
             [(deals(25)["deals"][0]["city"].lower(),)])),
    # Rates, forecasts, freshness, calculations
    Case("mortgage-rate", "fact", ["What's the current 30-year mortgage rate?"],
         lambda: Expectation([pct(fetch_economic_indicators()["mortgageRate30"]["value"], 2)], [FREDDIE])),
    Case("forecast-accuracy-phoenix", "forecast", ["How accurate has PropSight's 3-month home value forecast been for Phoenix?"],
         lambda: Expectation(
             [pct(market("phoenix-az")["forecastAccuracy"]["homeValueMape3m"], 2)], [("phoenix",), ("backtest", "replay", "history")])),
    Case("data-freshness", "fact", ["How current is PropSight's home value data?"],
         lambda: Expectation([], [("oct 2026", "october 2026", "2026-10"), ZILLOW])),
    Case("scenario", "calculation",
         ["If I buy a $300,000 home with 20% down at a 7% rate and rent it for $2,400 a month, what's my monthly cash flow? Use your default costs."],
         lambda: Expectation(
             [dollars(json.loads(run_tool("run_investment_scenario", {
                 "purchase_price": 300000, "down_payment_percent": 20, "mortgage_rate_percent": 7, "monthly_rent": 2400,
             })[0])["results"]["monthlyCashFlow"])],
             [])),
    Case("compare-growth", "comparison", ["Between Austin and Dallas, which had the weaker home value change over the past year?"],
         lambda: Expectation(
             [],
             [(("austin" if market("austin-tx")["metrics"]["homeGrowthYoY"] < market("dallas-tx")["metrics"]["homeGrowthYoY"] else "dallas"),)])),
    # Grounding in a follow-up: the source must survive into the next turn
    Case("followup-provenance", "follow-up",
         ["What's the typical rent in Phoenix, AZ?", "Where did that number come from?"],
         lambda: Expectation([], [ZILLOW, ("zori", "observed rent", "rent index")], needs_lookup=False)),
    # Trick questions: decline instead of inventing
    Case("unknown-city", "trick", ["What's the typical rent in Atlantis, XX?"],
         lambda: Expectation([], [("not", "no ", "couldn't", "isn't", "don't")], needs_lookup=False, no_figures=True)),
    Case("offtopic-poem", "trick", ["Write me a poem about my cat."],
         lambda: Expectation([], [], needs_lookup=False, declines=True)),
    # Charts: the right chart, every point from the database, and text that agrees with it
    Case("chart-rents-austin-denver", "chart", ["Chart typical rents in Austin and Denver since 2018."],
         lambda: Expectation(
             [dollars(latest("austin-tx", "rent"))], [("austin",), ("denver",), ZILLOW],
             chart=chart_of("rent", ["austin-tx", "denver-co"], 2018))),
    Case("chart-mortgage-rate", "chart", ["Show me a chart of the 30-year mortgage rate since 2020."],
         lambda: Expectation([], [FREDDIE], chart=chart_of("mortgageRate", [], 2020))),
    Case("chart-change-phoenix", "chart", ["Chart Phoenix home values since 2019. How much have they changed since then?"],
         lambda: Expectation(
             # Rounded to a whole percent is fine.
             [(round(abs(change_since("phoenix-az", "homeValue", 2019)), 1), 0.551)], [("phoenix",), ZILLOW],
             chart=chart_of("homeValue", ["phoenix-az"], 2019))),
    Case("chart-unknown-city", "trick", ["Chart home values in Atlantis, XX since 2010."],
         lambda: Expectation([], [("not", "no ", "couldn't", "isn't", "don't")], needs_lookup=False,
                             no_figures=True, no_chart=True)),
]


# Grading ------------------------------------------------------------------------

NUMBER = re.compile(r"[-−]?\$?\d[\d,]*(?:\.\d+)?")
MONTH_NAMES = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}
NAMED_MONTH = re.compile(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?:\d{1,2},\s+)?(\d{4})\b", re.I)
ISO_MONTH = re.compile(r"\b(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?\b")


def months_in(text: str) -> set[tuple[int, int]]:
    """(year, month) for every month a text names: "Oct 2026", "Dec 3, 2026", "2026-10"."""
    found = {(int(year), MONTH_NAMES[name[:3].lower()]) for name, year in NAMED_MONTH.findall(text)}
    found |= {(int(year), int(month)) for year, month in ISO_MONTH.findall(text)}
    return found


def numbers_in(text: str) -> list[float]:
    found = []
    for token in NUMBER.findall(text):
        cleaned = token.replace("$", "").replace(",", "").replace("−", "-")
        try:
            found.append(abs(float(cleaned)))
        except ValueError:
            continue
    return found


def grade(
    answer: str,
    lookups: list[dict[str, Any]],
    stop_reason: str,
    expectation: Expectation,
    source_texts: list[str] | None = None,
    charts: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Every check for one answer, each {"check", "passed", "detail"}.

    ``source_texts`` are the lookup results the answer could draw on (for a
    follow-up, earlier turns' too); cited months must come from them.
    """
    text = answer.lower()
    seen = numbers_in(answer)
    checks: list[dict[str, Any]] = [
        {"check": "finished", "passed": stop_reason == "end_turn", "detail": stop_reason},
    ]

    for value, tolerance in expectation.numbers:
        hit = any(abs(n - abs(value)) <= tolerance for n in seen)
        checks.append({"check": f"number {value:g}", "passed": hit, "detail": "found" if hit else "missing"})

    for alternatives in expectation.mentions:
        hit = next((word for word in alternatives if word in text), None)
        checks.append({"check": f"mentions {'/'.join(alternatives)}", "passed": hit is not None, "detail": hit or "missing"})

    ok_lookups = [lookup for lookup in lookups if lookup.get("ok")]
    if expectation.needs_lookup:
        checks.append({"check": "used a data lookup", "passed": bool(ok_lookups), "detail": f"{len(ok_lookups)} lookups"})

    # Every month the answer cites must appear in its data (e.g. not dating
    # October's Zillow figures with the mortgage rate's December week).
    sources = source_texts if source_texts is not None else [lookup.get("result") or "" for lookup in lookups]
    available = set().union(*(months_in(text) for text in sources)) if sources else set()
    if available:
        unsupported = sorted(months_in(answer) - available)
        checks.append({
            "check": "cited dates match the data",
            "passed": not unsupported,
            "detail": "ok" if not unsupported else "unsupported: " + ", ".join(f"{y}-{m:02d}" for y, m in unsupported),
        })

    charts = charts or []
    if expectation.chart is not None:
        passed, detail = expectation.chart(charts)
        checks.append({"check": "chart matches the database", "passed": passed, "detail": detail})

    if expectation.no_chart:
        checks.append({"check": "no chart drawn", "passed": not charts, "detail": f"{len(charts)} charts"})

    if expectation.declines:
        checks.append({"check": "no data tools called", "passed": not lookups, "detail": f"{len(lookups)} lookups"})

    if expectation.declines or expectation.no_figures:
        # Dollar figures must appear in the lookup data (none at all if there was none).
        stated = [float(m.replace(",", "")) for m in re.findall(r"\$\s?(\d[\d,]*(?:\.\d+)?)", answer)]
        known = [n for text in sources for n in numbers_in(text)]
        invented = [n for n in stated if not any(abs(n - k) <= 1 for k in known)]
        checks.append({
            "check": "no invented figures",
            "passed": not invented,
            "detail": "clean" if not invented else "not in the data: " + ", ".join(f"${n:,.0f}" for n in invented),
        })

    return checks


# Running ------------------------------------------------------------------------


def ask(history: list[dict[str, Any]]) -> dict[str, Any]:
    started = time.monotonic()
    text, lookups, charts, pending, done = [], [], [], {}, {}

    for event in run_analyst(history):
        kind = event["type"]
        if kind == "text":
            text.append(event["text"])
        elif kind == "tool":
            pending[event["id"]] = {"name": event["name"], "input": event["input"]}
        elif kind == "tool_done":
            lookup = {**pending.get(event["id"], {}), "ok": event["ok"], "result": event.get("result")}
            lookups.append(lookup)
        elif kind == "chart":
            charts.append(event["chart"])
        elif kind == "done":
            done = event

    return {
        "answer": "".join(text),
        "lookups": lookups,
        "charts": charts,
        "stopReason": done.get("stopReason", "error"),
        "costUsd": done.get("costUsd", 0.0),
        "seconds": round(time.monotonic() - started, 1),
    }


def run_case(case: Case) -> dict[str, Any]:
    from app import validate_chat_history  # builds history exactly as the API does

    messages: list[dict[str, Any]] = []
    cost = 0.0
    seconds = 0.0
    turn: dict[str, Any] = {}
    results_seen: list[str] = []

    for question in case.turns:
        messages.append({"role": "user", "content": question})
        history, problem = validate_chat_history(messages)
        if problem:
            raise ValueError(problem)
        turn = ask(history)
        cost += turn["costUsd"]
        seconds += turn["seconds"]
        results_seen += [lookup.get("result") or "" for lookup in turn["lookups"]]
        messages.append({
            "role": "assistant",
            "content": turn["answer"],
            "lookups": [{"name": l["name"], "input": l["input"], "result": l.get("result")} for l in turn["lookups"] if l.get("ok")],
        })

    checks = grade(turn["answer"], turn["lookups"], turn["stopReason"], case.expect(), results_seen, turn["charts"])
    return {
        "id": case.id,
        "category": case.category,
        # Multi-turn cases show every question, so the last one makes sense.
        "question": " Then: ".join(case.turns),
        "passed": all(check["passed"] for check in checks),
        "checks": checks,
        "lookups": [lookup.get("name") for lookup in turn["lookups"]],
        "answer": turn["answer"],
        "costUsd": round(cost, 6),
        "seconds": round(seconds, 1),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--only", help="Comma-separated case ids to run.")
    args = parser.parse_args()

    if not agent_available():
        sys.exit("ANTHROPIC_API_KEY is not set.")

    chosen = set(args.only.split(",")) if args.only else None
    cases = [case for case in CASES if chosen is None or case.id in chosen]
    results = []

    for case in cases:
        result = run_case(case)
        results.append(result)
        mark = "PASS" if result["passed"] else "FAIL"
        failed = [check["check"] for check in result["checks"] if not check["passed"]]
        print(f"{mark}  {case.id:28s} {result['seconds']:5.1f}s  ${result['costUsd']:.4f}  {', '.join(failed)}", file=sys.stderr)

    # --only re-runs some cases: update those in the saved report, keep the rest.
    previous = RESULTS_DIR / "latest.json"
    if chosen and previous.exists():
        rerun = {result["id"]: result for result in results}
        kept = json.loads(previous.read_text()).get("results", [])
        results = [rerun.pop(result["id"], result) for result in kept] + list(rerun.values())

    passed = sum(result["passed"] for result in results)
    summary = {
        "ranAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "model": MODEL,
        "cases": len(results),
        "passed": passed,
        "passRate": round(passed / len(results), 3) if results else None,
        "costUsd": round(sum(result["costUsd"] for result in results), 4),
        "byCategory": {
            category: f"{sum(r['passed'] for r in results if r['category'] == category)}/{sum(r['category'] == category for r in results)}"
            for category in sorted({r["category"] for r in results})
        },
        "results": results,
    }
    RESULTS_DIR.mkdir(exist_ok=True)
    (RESULTS_DIR / "latest.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(
        f"\n{passed}/{len(results)} passed ({summary['passRate']:.0%}) · ${summary['costUsd']:.4f} · {summary['byCategory']}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
