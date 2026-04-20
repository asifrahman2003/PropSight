from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from flask import Flask, jsonify, request


@dataclass(frozen=True)
class MarketMetrics:
    typicalHomeValue: int
    typicalRent: int
    homeGrowthYoY: float
    rentGrowthYoY: float
    vacancyRate: float
    affordabilityIndex: float
    rentToPriceRatio: float


MONTHS = [
    "May 2025",
    "Jun 2025",
    "Jul 2025",
    "Aug 2025",
    "Sep 2025",
    "Oct 2025",
    "Nov 2025",
    "Dec 2025",
    "Jan 2026",
    "Feb 2026",
    "Mar 2026",
    "Apr 2026",
]


def build_trend(
    home_start: int,
    home_step: int,
    rent_start: int,
    rent_step: int,
    affordability_start: float,
    affordability_step: float,
    vacancy_start: float,
    vacancy_step: float,
) -> list[dict[str, float | int | str]]:
    return [
        {
            "month": month,
            "homeValue": home_start + index * home_step,
            "rent": rent_start + index * rent_step,
            "affordability": round(affordability_start + index * affordability_step, 2),
            "vacancyRate": round(vacancy_start + index * vacancy_step, 2),
        }
        for index, month in enumerate(MONTHS)
    ]


def create_geo(
    market_id: str,
    label: str,
    latitude: float,
    longitude: float,
    bounds: dict[str, float],
) -> dict[str, Any]:
    return {
        "center": {
            "latitude": latitude,
            "longitude": longitude,
        },
        "bounds": bounds,
        "feature": {
            "type": "Feature",
            "properties": {
                "marketId": market_id,
                "label": label,
                "regionType": "city",
            },
            "geometry": {
                "type": "Point",
                "coordinates": [longitude, latitude],
            },
        },
    }


MARKETS = [
    {
        "id": "phoenix-az",
        "city": "Phoenix",
        "state": "AZ",
        "metro": "Phoenix-Mesa-Chandler",
        "county": "Maricopa County",
        "zipSamples": ["85003", "85016", "85032"],
        "population": 1625000,
        "overview": "Phoenix is showing solid long-term price momentum with moderate rental growth and increasing pressure on affordability.",
        "geo": create_geo(
            "phoenix-az",
            "Phoenix, AZ",
            33.4484,
            -112.074,
            {"north": 33.92, "south": 33.22, "east": -111.75, "west": -112.33},
        ),
        "metrics": asdict(
            MarketMetrics(
                typicalHomeValue=482000,
                typicalRent=2290,
                homeGrowthYoY=6.4,
                rentGrowthYoY=2.8,
                vacancyRate=5.9,
                affordabilityIndex=66,
                rentToPriceRatio=5.7,
            )
        ),
        "trend": build_trend(454000, 2550, 2205, 8, 72, -0.5, 5.4, 0.05),
    },
    {
        "id": "tucson-az",
        "city": "Tucson",
        "state": "AZ",
        "metro": "Tucson",
        "county": "Pima County",
        "zipSamples": ["85705", "85710", "85745"],
        "population": 547000,
        "overview": "Tucson maintains a stronger rent-to-price balance than many large metros, with steadier appreciation and more manageable affordability pressure.",
        "geo": create_geo(
            "tucson-az",
            "Tucson, AZ",
            32.2226,
            -110.9747,
            {"north": 32.47, "south": 31.99, "east": -110.71, "west": -111.25},
        ),
        "metrics": asdict(
            MarketMetrics(
                typicalHomeValue=356000,
                typicalRent=1840,
                homeGrowthYoY=4.1,
                rentGrowthYoY=3.5,
                vacancyRate=5.2,
                affordabilityIndex=73,
                rentToPriceRatio=6.2,
            )
        ),
        "trend": build_trend(340000, 1380, 1770, 6, 76, -0.3, 5.0, 0.02),
    },
    {
        "id": "dallas-tx",
        "city": "Dallas",
        "state": "TX",
        "metro": "Dallas-Fort Worth-Arlington",
        "county": "Dallas County",
        "zipSamples": ["75201", "75214", "75248"],
        "population": 1303000,
        "overview": "Dallas remains an active investment market with healthy rental demand and balanced growth across home values and rents.",
        "geo": create_geo(
            "dallas-tx",
            "Dallas, TX",
            32.7767,
            -96.797,
            {"north": 33.02, "south": 32.55, "east": -96.52, "west": -97.02},
        ),
        "metrics": asdict(
            MarketMetrics(
                typicalHomeValue=402000,
                typicalRent=2140,
                homeGrowthYoY=5.2,
                rentGrowthYoY=4.0,
                vacancyRate=6.1,
                affordabilityIndex=70,
                rentToPriceRatio=6.4,
            )
        ),
        "trend": build_trend(383000, 1730, 2060, 7, 74, -0.35, 5.7, 0.04),
    },
    {
        "id": "atlanta-ga",
        "city": "Atlanta",
        "state": "GA",
        "metro": "Atlanta-Sandy Springs-Roswell",
        "county": "Fulton County",
        "zipSamples": ["30303", "30318", "30342"],
        "population": 510000,
        "overview": "Atlanta shows strong renter demand and stable yield potential, though affordability pressure is rising in core neighborhoods.",
        "geo": create_geo(
            "atlanta-ga",
            "Atlanta, GA",
            33.749,
            -84.388,
            {"north": 33.94, "south": 33.61, "east": -84.21, "west": -84.55},
        ),
        "metrics": asdict(
            MarketMetrics(
                typicalHomeValue=418000,
                typicalRent=2195,
                homeGrowthYoY=5.6,
                rentGrowthYoY=4.3,
                vacancyRate=5.8,
                affordabilityIndex=68,
                rentToPriceRatio=6.3,
            )
        ),
        "trend": build_trend(397000, 1900, 2100, 8, 73, -0.4, 5.4, 0.03),
    },
]


def normalize(value: str) -> str:
    return value.strip().lower()


def market_by_id(market_id: str) -> dict[str, Any] | None:
    return next((market for market in MARKETS if market["id"] == market_id), None)


def search_markets(query: str) -> list[dict[str, Any]]:
    normalized_query = normalize(query)

    if not normalized_query:
        return MARKETS

    def matches(market: dict[str, Any]) -> bool:
        searchable = [
            market["city"],
            market["state"],
            market["metro"],
            market["county"],
            f"{market['city']} {market['state']}",
            *market["zipSamples"],
        ]

        return any(normalized_query in normalize(value) for value in searchable)

    return [market for market in MARKETS if matches(market)]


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
    app = Flask(__name__)

    @app.after_request
    def add_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS"
        return response

    @app.get("/health")
    def health():
        return jsonify({"status": "ok", "service": "propsight-api"})

    @app.get("/markets")
    def markets():
        query = request.args.get("q", "")
        return jsonify({"markets": search_markets(query)})

    @app.get("/market/<market_id>")
    def market_detail(market_id: str):
        market = market_by_id(market_id)

        if market is None:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify({"market": market})

    @app.post("/compare")
    def compare_markets():
        payload = request.get_json(silent=True) or {}
        market_ids = payload.get("marketIds", [])

        if not isinstance(market_ids, list):
            return jsonify({"error": "marketIds must be a list"}), 400

        selected_markets = [
            market for market in MARKETS if market["id"] in set(market_ids)
        ]
        return jsonify({"markets": selected_markets})

    @app.get("/insights")
    def market_insights():
        market_id = request.args.get("marketId", "")
        market = market_by_id(market_id)

        if market is None:
            return jsonify({"error": "Market not found", "marketId": market_id}), 404

        return jsonify(
            {
                "marketId": market_id,
                "insights": get_market_insights(market["metrics"]),
            }
        )

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
