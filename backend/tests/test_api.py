from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path


TEST_DB_DIR = tempfile.TemporaryDirectory()
os.environ["PROPSIGHT_DB_PATH"] = str(Path(TEST_DB_DIR.name) / "propsight-test.db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app  # noqa: E402


class PropSightApiTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.app = create_app()
        cls.client = cls.app.test_client()

    @classmethod
    def tearDownClass(cls) -> None:
        TEST_DB_DIR.cleanup()

    def test_markets_returns_search_metadata(self) -> None:
        response = self.client.get("/markets?q=pho&limit=2")

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload["metadata"]["query"], "pho")
        self.assertEqual(payload["metadata"]["totalMatches"], 1)
        self.assertEqual(payload["markets"][0]["id"], "phoenix-az")
        self.assertIn("city", payload["markets"][0]["search"]["matchedFields"])

    def test_market_detail_returns_market(self) -> None:
        response = self.client.get("/market/phoenix-az")

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload["market"]["city"], "Phoenix")
        self.assertEqual(len(payload["market"]["trend"]), 12)

    def test_missing_market_returns_404(self) -> None:
        response = self.client.get("/market/not-real")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json()["marketId"], "not-real")

    def test_compare_returns_requested_order(self) -> None:
        response = self.client.post(
            "/compare",
            json={"marketIds": ["dallas-tx", "phoenix-az"]},
        )

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(
            [market["id"] for market in payload["markets"]],
            ["dallas-tx", "phoenix-az"],
        )

    def test_insights_returns_rule_based_labels(self) -> None:
        response = self.client.get("/insights?marketId=tucson-az")

        self.assertEqual(response.status_code, 200)
        labels = [insight["label"] for insight in response.get_json()["insights"]]
        self.assertIn("Strong rent-to-price ratio", labels)

    def test_forecast_returns_projection(self) -> None:
        response = self.client.get("/forecast?marketId=phoenix-az&months=3")

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload["horizonMonths"], 3)
        self.assertEqual(len(payload["projection"]), 3)
        self.assertEqual(payload["projection"][0]["month"], "May 2026")

    def test_saved_markets_flow(self) -> None:
        headers = {"X-PropSight-User": "test-user"}

        empty_response = self.client.get("/saved-markets", headers=headers)
        self.assertEqual(empty_response.status_code, 200)
        self.assertEqual(empty_response.get_json()["savedMarketIds"], [])

        save_response = self.client.post(
            "/saved-markets",
            json={"marketId": "phoenix-az"},
            headers=headers,
        )
        self.assertEqual(save_response.status_code, 200)
        self.assertEqual(save_response.get_json()["savedMarketIds"], ["phoenix-az"])

        saved_response = self.client.get("/saved-markets", headers=headers)
        self.assertEqual(saved_response.status_code, 200)
        self.assertEqual(saved_response.get_json()["markets"][0]["id"], "phoenix-az")

        delete_response = self.client.delete(
            "/saved-markets/phoenix-az",
            headers=headers,
        )
        self.assertEqual(delete_response.status_code, 200)
        self.assertEqual(delete_response.get_json()["savedMarketIds"], [])


if __name__ == "__main__":
    unittest.main()
