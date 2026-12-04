# File: backend/app.py
# Author: Asifur Rahman
# Purpose: Flask API: routes for markets, deals, forecasts, accounts, the AI analyst and site overview, plus CORS, rate limits and gzip.

from __future__ import annotations

import gzip
import hashlib
import json
import os
import re
import time
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, request, stream_with_context
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import check_password_hash, generate_password_hash

from analyst import MAX_TOOL_CALLS, agent_available, run_analyst
from analyst import MODEL as ANALYST_MODEL
from analyst_tools import TOOLS
from database import (
    agent_questions_today,
    create_auth_session,
    create_user,
    delete_auth_session,
    delete_saved_market_for_user,
    ensure_seeded,
    fetch_market,
    fetch_markets_by_ids,
    fetch_saved_market_ids,
    fetch_saved_markets,
    fetch_user_by_session_token,
    fetch_economic_indicators,
    fetch_latest_backtest,
    fetch_market_history,
    fetch_mortgage_rate_history,
    fetch_user_credentials,
    record_agent_usage,
    get_data_source_status,
    save_market_for_user,
    search_markets,
    utc_day,
)
from deal_finder import SORT_KEYS, DealAssumptions, find_deals
from forecasting import build_forecast
from market_seed import MARKET_SEED
from rate_limit import SlidingWindowLimiter

DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"

# AI analyst limits: questions per signed-in user per day (UTC), and for
# everyone combined, so a busy day cannot run past the API budget.
AGENT_DAILY_LIMIT = int(os.environ.get("PROPSIGHT_AGENT_DAILY_LIMIT", "20"))
AGENT_GLOBAL_DAILY_LIMIT = int(os.environ.get("PROPSIGHT_AGENT_GLOBAL_DAILY_LIMIT", "200"))
# Visitors can try the analyst without an account: a few questions each per
# day, from a shared guest allowance that leaves room under the global limit
# for signed-in users. Set the per-guest limit to 0 to require sign-in.
AGENT_GUEST_DAILY_LIMIT = int(os.environ.get("PROPSIGHT_AGENT_GUEST_DAILY_LIMIT", "3"))
AGENT_GUEST_POOL_DAILY_LIMIT = int(
    os.environ.get("PROPSIGHT_AGENT_GUEST_POOL_DAILY_LIMIT", "30")
)
AGENT_MAX_MESSAGES = 20
AGENT_MAX_USER_CHARS = 2_000
AGENT_MAX_ASSISTANT_CHARS = 8_000
TOOL_NAMES = {tool["name"] for tool in TOOLS}
# Earlier lookup results resent with follow-up questions, capped to keep cost low.
AGENT_MAX_LOOKUP_RESULT_CHARS = 2_500
AGENT_MAX_LOOKUP_NOTE_CHARS = 8_000

# Compared against when an email has no account, so a login attempt takes
# about the same time whether or not the email exists.
UNKNOWN_USER_PASSWORD_HASH = generate_password_hash("propsight-unknown-user")


def get_market_insights(
    metrics: dict[str, float],
    data_coverage: dict[str, bool] | None = None,
) -> list[dict[str, str]]:
    insights: list[dict[str, str]] = []
    coverage = data_coverage or {}

    if metrics["rentToPriceRatio"] >= 6.1:
        insights.append({"label": "Strong rent-to-price ratio", "tone": "positive"})

    if metrics["homeGrowthYoY"] - metrics["rentGrowthYoY"] >= 2:
        insights.append(
            {"label": "Fast home appreciation, weaker cash flow", "tone": "caution"}
        )

    # 30% is the federal rent-burden line; 33%+ marks cities clearly above it.
    if coverage.get("rentBurden", True) and metrics["rentBurden"] >= 33:
        insights.append({"label": "High renter cost burden", "tone": "caution"})

    if coverage.get("vacancyRate", True) and metrics["vacancyRate"] <= 5.5:
        insights.append({"label": "Lower vacancy pressure", "tone": "positive"})

    if not insights:
        insights.append({"label": "Moderate rental potential", "tone": "neutral"})

    return insights


TRUST_PROXY = os.environ.get("PROPSIGHT_TRUST_PROXY") == "1"



# Fields of a market that only the single-market page uses.
DETAIL_ONLY_FIELDS = frozenset({"provenance", "trend", "yearly", "overview"})
GZIP_MIN_BYTES = 1_024
GZIP_TYPES = ("application/json", "text/plain", "text/csv")


def gzip_response(response: Response) -> Response:
    """Gzip JSON responses when the browser accepts it.

    Streams (the analyst's server-sent events) are left alone: compressing
    them would hold back text until the answer ends.
    """
    if (
        response.direct_passthrough
        or response.is_streamed
        or response.status_code < 200
        or response.status_code >= 300
        or "Content-Encoding" in response.headers
        or not response.mimetype.startswith(GZIP_TYPES)
        or "gzip" not in request.headers.get("Accept-Encoding", "").lower()
    ):
        return response

    body = response.get_data()
    if len(body) < GZIP_MIN_BYTES:
        return response

    response.set_data(gzip.compress(body, compresslevel=6))
    response.headers["Content-Encoding"] = "gzip"
    response.headers["Content-Length"] = str(len(response.get_data()))
    response.vary.add("Accept-Encoding")
    return response


API_VERSION = "0.9"
EVAL_RESULTS_PATH = Path(__file__).resolve().parent / "eval_results" / "latest.json"

OVERVIEW_CACHE_SECONDS = 600
# Rent-to-price bins for the home page chart: under 3%, 3-4%, ... 11-12%, 12%+.
YIELD_BIN_EDGES = list(range(3, 13))


def median(values: list[float]) -> float | None:
    ordered = sorted(values)
    if not ordered:
        return None
    middle = len(ordered) // 2
    return ordered[middle] if len(ordered) % 2 else (ordered[middle - 1] + ordered[middle]) / 2


def build_overview() -> dict[str, Any]:
    markets = search_markets("")[0]
    metrics = [market["metrics"] for market in markets]

    latest_rate = fetch_economic_indicators().get("mortgageRate30")
    rate = latest_rate["value"] if latest_rate else DealAssumptions.mortgage_rate_percent
    deals = find_deals(markets, DealAssumptions(down_payment_percent=20.0, mortgage_rate_percent=rate), limit=1)

    yields = [m["rentToPriceRatio"] for m in metrics]
    labels = [f"<{YIELD_BIN_EDGES[0]}%"] + [
        f"{low}-{high}%" for low, high in zip(YIELD_BIN_EDGES, YIELD_BIN_EDGES[1:])
    ] + [f"{YIELD_BIN_EDGES[-1]}%+"]
    counts = [0] * len(labels)
    for value in yields:
        index = sum(value >= edge for edge in YIELD_BIN_EDGES)
        counts[index] += 1

    accuracy = None
    backtest = fetch_latest_backtest()
    if backtest:
        accuracy = {
            "since": backtest.get("outOfSampleStart"),
            "metrics": {
                metric: {
                    "mape": backtest["metrics"][metric]["3"]["outOfSample"]["mape"],
                    "naiveMape": backtest["metrics"][metric]["3"]["outOfSample"]["naiveMape"],
                }
                for metric in ("homeValue", "rent")
            },
        }

    status = get_data_source_status()
    last_run = status.get("lastSuccessfulRun") or {}
    data_month = max(
        (
            source.get("latestMonth") or ""
            for source in (last_run.get("summary") or {}).get("sources", [])
            if source.get("source") == "zillow"
        ),
        default=None,
    )

    return {
        "markets": len(markets),
        "observations": status["catalog"]["sourceObservations"],
        "medians": {
            "homeValue": median([m["typicalHomeValue"] for m in metrics]),
            "homeGrowthYoY": median([m["homeGrowthYoY"] for m in metrics]),
            "rent": median([m["typicalRent"] for m in metrics]),
            "rentGrowthYoY": median([m["rentGrowthYoY"] for m in metrics]),
            "rentToPrice": median(yields),
        },
        "cashFlowPositive": deals["cashFlowPositive"],
        "dealAssumptions": {"downPaymentPercent": 20.0, "mortgageRatePercent": rate},
        "rentToPriceDistribution": [{"label": label, "count": count} for label, count in zip(labels, counts)],
        "forecastAccuracy": accuracy,
        "dataMonth": data_month or None,
        "lastRefresh": last_run.get("finishedAt"),
    }

def visitor_ip() -> str:
    """The visitor's address, for per-visitor limits.

    Behind Render, requests pass through Cloudflare, whose CF-Connecting-IP
    header holds the real visitor address; X-Forwarded-For there ends with a
    proxy's address, which would lump many visitors together. The header is
    only trusted behind the proxy (PROPSIGHT_TRUST_PROXY=1). If it were ever
    spoofed, the shared guest allowance still caps the total cost.
    """
    if TRUST_PROXY:
        forwarded = request.headers.get("CF-Connecting-IP", "").strip()

        if forwarded:
            return forwarded

    return request.remote_addr or "unknown"


def create_app() -> Flask:
    ensure_seeded(MARKET_SEED)
    app = Flask(__name__)

    if TRUST_PROXY:
        # Behind a hosting proxy, use X-Forwarded-For as the client address so
        # rate limits apply per visitor instead of to the proxy's address.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

    allowed_origins = {
        origin.strip().rstrip("/")
        for origin in os.environ.get(
            "PROPSIGHT_ALLOWED_ORIGINS", DEFAULT_ALLOWED_ORIGINS
        ).split(",")
        if origin.strip()
    }
    login_failures_by_email = SlidingWindowLimiter(limit=5, window_seconds=15 * 60)
    login_failures_by_ip = SlidingWindowLimiter(limit=20, window_seconds=15 * 60)
    registrations_by_ip = SlidingWindowLimiter(
        limit=int(os.environ.get("PROPSIGHT_SIGNUPS_PER_HOUR", "10")),
        window_seconds=60 * 60,
    )

    @app.after_request
    def add_cors_headers(response):
        origin = request.headers.get("Origin", "").rstrip("/")

        if origin in allowed_origins:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Headers"] = (
                "Content-Type, Authorization"
            )
            response.headers["Access-Control-Allow-Methods"] = (
                "GET,POST,DELETE,OPTIONS"
            )

        response.vary.add("Origin")
        return response

    @app.after_request
    def compress_response(response):
        return gzip_response(response)

    # The public site: the first https origin allowed to call this API.
    app_url = next((origin for origin in sorted(allowed_origins) if origin.startswith("https://")), None)

    @app.get("/")
    def api_index():
        return jsonify(
            {
                "service": "PropSight API",
                "version": API_VERSION,
                "status": "ok",
                "message": "JSON API behind PropSight, a housing market intelligence platform for 342 U.S. cities.",
                "app": app_url,
                "source": "https://github.com/asifrahman2003/PropSight",
                "health": "/health",
                "endpoints": {
                    "GET /markets?q=": "Search markets (summaries; add view=full for every field)",
                    "GET /market/<id>": "One market with provenance, trend and yearly history",
                    "GET /market/<id>/history": "Monthly home value and rent history",
                    "GET /overview": "Headline figures across all markets",
                    "POST /compare": "Two to four markets side by side",
                    "GET /forecast?marketId=": "3-month forecast with its backtested accuracy",
                    "GET /forecast/accuracy": "Latest forecast backtest",
                    "GET /deals": "Rank cities by rental return at today's mortgage rate",
                    "GET /indicators": "Latest 30-year mortgage rate",
                    "GET /indicators/history": "30-year mortgage rate since 1971",
                    "GET /data-sources": "Pipeline status and data coverage",
                    "GET /agent/status, POST /agent/chat": "AI analyst (streamed)",
                    "GET /agent/evals": "Latest AI analyst eval results",
                    "/auth/*, /saved-markets": "Accounts and saved markets",
                },
            }
        )

    @app.get("/health")
    def health():
        return jsonify({"status": "ok", "service": "propsight-api"})

    @app.get("/data-sources")
    def data_sources():
        return jsonify(get_data_source_status())

    @app.get("/indicators")
    def indicators():
        return jsonify({"indicators": fetch_economic_indicators()})

    @app.get("/deals")
    def deals():
        sort = request.args.get("sort", "cashOnCash")

        if sort not in SORT_KEYS:
            return jsonify({"error": f"sort must be one of {sorted(SORT_KEYS)}"}), 400

        rate = parse_float_arg("mortgageRate", None, 0.0, 20.0)
        rate_source = "request"

        if rate is None:
            latest = fetch_economic_indicators().get("mortgageRate30")
            rate = latest["value"] if latest else DealAssumptions.mortgage_rate_percent
            rate_source = (
                f"{latest['source']}, week of {latest['observedAt']}"
                if latest
                else "default (no current rate loaded)"
            )

        assumptions = DealAssumptions(
            down_payment_percent=parse_float_arg("downPaymentPercent", 20.0, 3.0, 100.0),
            mortgage_rate_percent=rate,
            insurance_percent=parse_float_arg("insurancePercent", 0.5, 0.0, 5.0),
            maintenance_percent=parse_float_arg("maintenancePercent", 8.0, 0.0, 50.0),
        )
        state = request.args.get("state", "").strip()
        result = find_deals(
            search_markets("")[0],
            assumptions,
            max_price=parse_float_arg("maxPrice", None, 10_000.0, 100_000_000.0),
            min_cash_on_cash=parse_float_arg("minCashOnCash", None, -100.0, 100.0),
            state=state if len(state) == 2 else None,
            sort=sort,
            limit=parse_int_arg("limit", default=25, minimum=1, maximum=100),
        )
        result["assumptions"]["mortgageRateSource"] = rate_source
        return jsonify(result)

    overview_cache: dict[str, Any] = {}

    @app.get("/overview")
    def overview():
        """Headline figures for the home page, cached briefly (data changes weekly)."""
        cached = overview_cache.get("value")
        if cached and time.monotonic() - overview_cache["at"] < OVERVIEW_CACHE_SECONDS:
            return jsonify(cached)

        value = build_overview()
        overview_cache.update(value=value, at=time.monotonic())
        return jsonify(value)

    @app.post("/auth/register")
    def register():
        client_ip = visitor_ip()
        retry_after = registrations_by_ip.retry_after(client_ip)

        if retry_after is not None:
            return too_many_requests(
                "Too many sign-up attempts. Try again later.", retry_after
            )

        registrations_by_ip.hit(client_ip)
        payload = request.get_json(silent=True) or {}
        name = str(payload.get("name", "")).strip()
        email = str(payload.get("email", "")).strip().lower()
        password = str(payload.get("password", ""))

        validation_error = validate_registration(name, email, password)

        if validation_error:
            return jsonify({"error": validation_error}), 400

        user = create_user(name, email, generate_password_hash(password))

        if user is None:
            return jsonify({"error": "An account with this email already exists."}), 409

        token = create_auth_session(user["id"])
        return jsonify({"user": user, "token": token}), 201

    @app.post("/auth/login")
    def login():
        payload = request.get_json(silent=True) or {}
        email = str(payload.get("email", "")).strip().lower()
        password = str(payload.get("password", ""))
        client_ip = visitor_ip()
        retry_after = max(
            login_failures_by_email.retry_after(email) or 0,
            login_failures_by_ip.retry_after(client_ip) or 0,
        )

        if retry_after:
            return too_many_requests(
                "Too many failed sign-in attempts. Try again later.", retry_after
            )

        credentials = fetch_user_credentials(email)
        password_hash = (
            credentials["password_hash"]
            if credentials is not None
            else UNKNOWN_USER_PASSWORD_HASH
        )
        password_matches = check_password_hash(password_hash, password)

        if credentials is None or not password_matches:
            login_failures_by_email.hit(email)
            login_failures_by_ip.hit(client_ip)
            return jsonify({"error": "Invalid email or password."}), 401

        login_failures_by_email.reset(email)

        user = {
            "id": credentials["id"],
            "name": credentials["name"],
            "email": credentials["email"],
            "createdAt": credentials["created_at"],
        }
        token = create_auth_session(user["id"])
        return jsonify({"user": user, "token": token})

    @app.get("/auth/me")
    def current_user():
        user = get_current_user()

        if user is None:
            return unauthorized_response()

        return jsonify({"user": user})

    @app.post("/auth/logout")
    def logout():
        token = get_bearer_token()

        if not token or fetch_user_by_session_token(token) is None:
            return unauthorized_response()

        delete_auth_session(token)
        return jsonify({"status": "signed-out"})

    @app.get("/markets")
    def markets():
        query = request.args.get("q", "")
        limit = parse_int_arg("limit", default=None, minimum=1, maximum=50)
        matched_markets, metadata = search_markets(query, limit=limit)

        # List pages need only the summary; the market page reads the full
        # record from /market/<id>. This drops ~80% of the payload.
        if request.args.get("view") != "full":
            matched_markets = [
                {key: value for key, value in market.items() if key not in DETAIL_ONLY_FIELDS}
                for market in matched_markets
            ]

        return jsonify({"markets": matched_markets, "metadata": metadata})

    @app.get("/market/<market_id>/history")
    def market_history(market_id: str):
        history = fetch_market_history(market_id)

        if history is None:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify(history)

    @app.get("/indicators/history")
    def indicator_history():
        return jsonify(
            {
                "mortgageRate30": fetch_mortgage_rate_history(),
                "source": "Freddie Mac 30-year fixed rate (PMMS), monthly average of weekly values",
            }
        )

    @app.get("/market/<market_id>")
    def market_detail(market_id: str):
        market = fetch_market(market_id)

        if market is None:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify({"market": market})

    @app.post("/compare")
    def compare_markets():
        payload = request.get_json(silent=True) or {}
        market_ids = payload.get("marketIds", [])

        if not isinstance(market_ids, list):
            return jsonify({"error": "marketIds must be a list"}), 400

        selected_markets = fetch_markets_by_ids(
            [market_id for market_id in market_ids if isinstance(market_id, str)]
        )
        return jsonify({"markets": selected_markets})

    @app.get("/insights")
    def market_insights():
        market_id = request.args.get("marketId", "")
        market = fetch_market(market_id)

        if market is None:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify(
            {
                "marketId": market_id,
                "insights": get_market_insights(
                    market["metrics"],
                    market.get("dataCoverage"),
                ),
            }
        )

    @app.get("/forecast")
    def forecast():
        market_id = request.args.get("marketId", "")
        market = fetch_market(market_id)

        if market is None:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        horizon_months = parse_int_arg("months", default=3, minimum=1, maximum=12)
        forecast = build_forecast(market, horizon_months=horizon_months)
        backtest = fetch_latest_backtest()
        forecast["accuracy"] = {
            # This market's average 3-month miss, and the all-market figures.
            "market": market["forecastAccuracy"],
            "overall": (
                {
                    metric: horizons["3"]["all"]["mape"]
                    for metric, horizons in backtest["metrics"].items()
                }
                if backtest
                else None
            ),
            "backtestPeriod": (
                {"start": backtest["start"], "end": backtest["end"]} if backtest else None
            ),
        }
        return jsonify(forecast)

    def agent_asker() -> tuple[str, int, bool] | None:
        """Who is asking: (usage id, daily limit, is guest); None if not allowed."""
        user = get_current_user()

        if user is not None:
            return str(user["id"]), AGENT_DAILY_LIMIT, False

        if AGENT_GUEST_DAILY_LIMIT <= 0:
            return None

        # Guests are counted by IP address. Only a hash is stored, and it
        # includes the day, so the same visitor cannot be linked across days.
        client_ip = visitor_ip()
        digest = hashlib.sha256(f"{utc_day()}|{client_ip}".encode()).hexdigest()[:24]
        return f"guest:{digest}", AGENT_GUEST_DAILY_LIMIT, True

    @app.get("/agent/evals")
    def agent_evals():
        """The latest eval run (npm run eval:analyst), without the full answers."""
        try:
            report = json.loads(EVAL_RESULTS_PATH.read_text())
        except (FileNotFoundError, json.JSONDecodeError):
            return jsonify({"error": "No eval run has been saved yet."}), 404

        return jsonify(
            {
                **{key: report.get(key) for key in ("ranAt", "model", "cases", "passed", "passRate", "costUsd", "byCategory")},
                "results": [
                    {
                        "id": result["id"],
                        "category": result["category"],
                        "question": result["question"],
                        "passed": result["passed"],
                        "checks": [check["check"] for check in result["checks"]],
                        "lookups": len(result.get("lookups", [])),
                    }
                    for result in report.get("results", [])
                ],
            }
        )

    @app.get("/agent/status")
    def agent_status():
        asker = agent_asker()
        used = agent_questions_today(asker[0])["user"] if asker else None

        return jsonify(
            {
                "available": agent_available(),
                "model": ANALYST_MODEL,
                "signedIn": asker is not None and not asker[2],
                "guest": asker is not None and asker[2],
                "dailyLimit": asker[1] if asker else 0,
                "signedInDailyLimit": AGENT_DAILY_LIMIT,
                "usedToday": used,
            }
        )

    @app.post("/agent/chat")
    def agent_chat():
        asker = agent_asker()

        if asker is None:
            return jsonify({"error": "Sign in to ask the AI analyst."}), 401

        usage_id, daily_limit, is_guest = asker

        if not agent_available():
            return jsonify({"error": "The AI analyst is not set up on this server."}), 503

        history, problem = validate_chat_history((request.get_json(silent=True) or {}).get("messages"))

        if problem:
            return jsonify({"error": problem}), 400

        used = agent_questions_today(usage_id)

        if used["user"] >= daily_limit:
            return too_many_requests(
                f"You've used today's {daily_limit} guest questions. Sign in for "
                f"{AGENT_DAILY_LIMIT} a day, or come back after midnight UTC."
                if is_guest
                else f"You've used today's {daily_limit} questions. They reset at midnight UTC.",
                60 * 60,
            )

        if is_guest and used["guests"] >= AGENT_GUEST_POOL_DAILY_LIMIT:
            return too_many_requests(
                "Guest questions are used up for today. Sign in to keep asking, "
                "or come back after midnight UTC.",
                60 * 60,
            )

        if used["all"] >= AGENT_GLOBAL_DAILY_LIMIT:
            return too_many_requests(
                "The AI analyst has reached today's limit for all users. Please try tomorrow.",
                60 * 60,
            )

        # Count the question up front, so parallel requests cannot exceed the cap.
        record_agent_usage(usage_id, questions=1)
        user_id = usage_id

        def events():
            for event in run_analyst(history):
                if event["type"] == "done":
                    record_agent_usage(user_id, usage=event["usage"], cost=event["costUsd"])

                yield f"data: {json.dumps(event, separators=(',', ':'))}\n\n"

        return Response(
            stream_with_context(events()),
            mimetype="text/event-stream",
            # Ask proxies not to buffer, so text reaches the browser as it streams.
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    @app.get("/forecast/accuracy")
    def forecast_accuracy():
        backtest = fetch_latest_backtest()

        if backtest is None:
            return jsonify({"error": "No backtest has been run yet."}), 404

        return jsonify(backtest)

    @app.get("/saved-markets")
    def saved_markets():
        user = get_current_user()

        if user is None:
            return unauthorized_response()

        markets = fetch_saved_markets(user["id"])

        return jsonify(
            {
                "userId": user["id"],
                "savedMarketIds": [market["id"] for market in markets],
                "markets": markets,
            }
        )

    @app.post("/saved-markets")
    def save_market():
        user = get_current_user()

        if user is None:
            return unauthorized_response()

        payload = request.get_json(silent=True) or {}
        market_id = payload.get("marketId", "")

        if not isinstance(market_id, str) or not market_id:
            return jsonify({"error": "marketId is required"}), 400

        saved = save_market_for_user(user["id"], market_id)

        if not saved:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify(
            {
                "userId": user["id"],
                "savedMarketIds": fetch_saved_market_ids(user["id"]),
            }
        )

    @app.delete("/saved-markets/<market_id>")
    def delete_saved_market(market_id: str):
        user = get_current_user()

        if user is None:
            return unauthorized_response()

        delete_saved_market_for_user(user["id"], market_id)

        return jsonify(
            {
                "userId": user["id"],
                "savedMarketIds": fetch_saved_market_ids(user["id"]),
            }
        )

    return app


def parse_int_arg(
    name: str,
    default: int | None,
    minimum: int,
    maximum: int,
) -> int | None:
    raw_value = request.args.get(name)

    if raw_value is None:
        return default

    try:
        value = int(raw_value)
    except ValueError:
        return default

    return max(minimum, min(value, maximum))


def parse_float_arg(
    name: str,
    default: float | None,
    minimum: float,
    maximum: float,
) -> float | None:
    raw_value = request.args.get(name, "").strip()

    if not raw_value:
        return default

    try:
        value = float(raw_value)
    except ValueError:
        return default

    if value != value:  # NaN
        return default

    return max(minimum, min(value, maximum))


def describe_lookups(lookups: object) -> str:
    """A note listing the data lookups behind an earlier answer.

    Tool calls and results live on the server only for the length of one
    answer, so the browser sends back which lookups each answer made. Without
    this, the model sees its earlier numbers with no lookups behind them and
    may wrongly say they came from memory. Only real tool names are kept, so
    the browser cannot invent lookups.
    """
    if not isinstance(lookups, list):
        return ""

    calls = []
    budget = AGENT_MAX_LOOKUP_NOTE_CHARS

    for lookup in lookups[:MAX_TOOL_CALLS]:
        if not isinstance(lookup, dict) or lookup.get("name") not in TOOL_NAMES:
            continue

        arguments = lookup.get("input") if isinstance(lookup.get("input"), dict) else {}
        call = f"{lookup['name']}({json.dumps(arguments, separators=(',', ':'), default=str)[:200]})"
        result = lookup.get("result") if isinstance(lookup.get("result"), str) else ""
        shown = result[: max(0, min(AGENT_MAX_LOOKUP_RESULT_CHARS, budget))]
        budget -= len(shown)
        calls.append(f"- {call} returned: {shown}{'...' if len(shown) < len(result) else ''}"
                     if shown else f"- {call}")

    if not calls:
        return ""

    return "\n\n[Data lookups made for this answer:\n" + "\n".join(calls) + "]"


def validate_chat_history(messages: object) -> tuple[list[dict[str, str]], str | None]:
    """Chat turns from the browser as plain text, or an error message.

    Assistant turns may carry the lookups they made, which are added to their
    text as a note (see describe_lookups).
    """
    if not isinstance(messages, list) or not messages:
        return [], "messages must be a non-empty list."

    history: list[dict[str, str]] = []

    for message in messages[-AGENT_MAX_MESSAGES:]:
        if not isinstance(message, dict):
            return [], "Each message must be an object."

        role, content = message.get("role"), message.get("content")

        if role not in ("user", "assistant") or not isinstance(content, str):
            return [], "Each message needs a role (user or assistant) and text content."

        limit = AGENT_MAX_USER_CHARS if role == "user" else AGENT_MAX_ASSISTANT_CHARS

        if role == "user" and len(content) > limit:
            return [], f"Questions are limited to {limit} characters."

        if content.strip():
            note = describe_lookups(message.get("lookups")) if role == "assistant" else ""
            history.append({"role": role, "content": content[:limit] + note})

    while history and history[0]["role"] != "user":
        history.pop(0)

    if not history or history[-1]["role"] != "user":
        return [], "The last message must be a question from the user."

    return history, None


def validate_registration(name: str, email: str, password: str) -> str | None:
    if len(name) < 2 or len(name) > 80:
        return "Name must be between 2 and 80 characters."

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return "Enter a valid email address."

    if len(password) < 8:
        return "Password must be at least 8 characters."

    return None


def get_bearer_token() -> str:
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")

    if scheme.lower() != "bearer":
        return ""

    return token.strip()


def get_current_user() -> dict[str, str] | None:
    return fetch_user_by_session_token(get_bearer_token())


def unauthorized_response():
    return jsonify({"error": "Authentication required."}), 401


def too_many_requests(message: str, retry_after: int):
    response = jsonify({"error": message, "retryAfterSeconds": retry_after})
    response.status_code = 429
    response.headers["Retry-After"] = str(retry_after)
    return response


app = create_app()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.environ.get("PROPSIGHT_PORT", "5050")),
        # The Werkzeug debugger can run arbitrary code, so it is opt-in.
        debug=os.environ.get("PROPSIGHT_DEBUG") == "1",
    )
