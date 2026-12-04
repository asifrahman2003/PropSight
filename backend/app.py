from __future__ import annotations

import re

from flask import Flask, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from database import (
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
    fetch_user_credentials,
    get_data_source_status,
    save_market_for_user,
    search_markets,
)
from forecasting import build_forecast
from market_seed import MARKET_SEED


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

    if coverage.get("affordabilityIndex", True) and metrics["affordabilityIndex"] < 70:
        insights.append({"label": "Higher affordability pressure", "tone": "caution"})

    if coverage.get("vacancyRate", True) and metrics["vacancyRate"] <= 5.5:
        insights.append({"label": "Lower vacancy pressure", "tone": "positive"})

    if not insights:
        insights.append({"label": "Moderate rental potential", "tone": "neutral"})

    return insights


def create_app() -> Flask:
    ensure_seeded(MARKET_SEED)
    app = Flask(__name__)

    @app.after_request
    def add_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = (
            "Content-Type, Authorization"
        )
        response.headers["Access-Control-Allow-Methods"] = "GET,POST,DELETE,OPTIONS"
        return response

    @app.get("/")
    def api_index():
        return jsonify(
            {
                "service": "propsight-api",
                "status": "ok",
                "message": "PropSight Flask API. Open the Vite URL to use the app.",
                "health": "/health",
                "endpoints": [
                    "/auth/register",
                    "/auth/login",
                    "/auth/me",
                    "/markets",
                    "/market/<market_id>",
                    "/compare",
                    "/insights",
                    "/forecast",
                    "/saved-markets",
                    "/data-sources",
                ],
            }
        )

    @app.get("/health")
    def health():
        return jsonify({"status": "ok", "service": "propsight-api"})

    @app.get("/data-sources")
    def data_sources():
        return jsonify(get_data_source_status())

    @app.post("/auth/register")
    def register():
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
        credentials = fetch_user_credentials(email)

        if credentials is None or not check_password_hash(
            credentials["password_hash"], password
        ):
            return jsonify({"error": "Invalid email or password."}), 401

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
        return jsonify({"markets": matched_markets, "metadata": metadata})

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
        return jsonify(build_forecast(market, horizon_months=horizon_months))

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


app = create_app()


if __name__ == "__main__":
    import os

    app.run(
        host="127.0.0.1",
        port=int(os.environ.get("PROPSIGHT_PORT", "5050")),
        debug=True,
    )
