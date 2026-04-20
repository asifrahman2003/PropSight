from __future__ import annotations

from flask import Flask, jsonify, request

from database import (
    delete_saved_market_for_user,
    ensure_seeded,
    fetch_market,
    fetch_markets_by_ids,
    fetch_saved_market_ids,
    fetch_saved_markets,
    save_market_for_user,
    search_markets,
)
from forecasting import build_forecast
from market_seed import MARKET_SEED


def get_market_insights(metrics: dict[str, float]) -> list[dict[str, str]]:
    insights: list[dict[str, str]] = []

    if metrics["rentToPriceRatio"] >= 6.1:
        insights.append({"label": "Strong rent-to-price ratio", "tone": "positive"})

    if metrics["homeGrowthYoY"] - metrics["rentGrowthYoY"] >= 2:
        insights.append(
            {"label": "Fast home appreciation, weaker cash flow", "tone": "caution"}
        )

    if metrics["affordabilityIndex"] < 70:
        insights.append({"label": "Higher affordability pressure", "tone": "caution"})

    if metrics["vacancyRate"] <= 5.5:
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
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "GET,POST,DELETE,OPTIONS"
        return response

    @app.get("/health")
    def health():
        return jsonify({"status": "ok", "service": "propsight-api"})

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
                "insights": get_market_insights(market["metrics"]),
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
        user_id = get_user_id()
        markets = fetch_saved_markets(user_id)

        return jsonify(
            {
                "userId": user_id,
                "savedMarketIds": [market["id"] for market in markets],
                "markets": markets,
            }
        )

    @app.post("/saved-markets")
    def save_market():
        user_id = get_user_id()
        payload = request.get_json(silent=True) or {}
        market_id = payload.get("marketId", "")

        if not isinstance(market_id, str) or not market_id:
            return jsonify({"error": "marketId is required"}), 400

        saved = save_market_for_user(user_id, market_id)

        if not saved:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify(
            {
                "userId": user_id,
                "savedMarketIds": fetch_saved_market_ids(user_id),
            }
        )

    @app.delete("/saved-markets/<market_id>")
    def delete_saved_market(market_id: str):
        user_id = get_user_id()
        delete_saved_market_for_user(user_id, market_id)

        return jsonify(
            {
                "userId": user_id,
                "savedMarketIds": fetch_saved_market_ids(user_id),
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


def get_user_id() -> str:
    return request.headers.get("X-PropSight-User", "demo-user")


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
