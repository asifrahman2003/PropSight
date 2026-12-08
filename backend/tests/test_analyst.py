# File: backend/tests/test_analyst.py
# Author: Asifur Rahman
# Purpose: Tests for the AI analyst loop and its tools, using a scripted fake Claude client.

"""Tests for the AI analyst. A scripted fake client stands in for Claude, so
these run offline and cost nothing."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import anthropic  # noqa: E402
import httpx2  # noqa: E402

import analyst  # noqa: E402
from analyst import MAX_TOOL_CALLS, MAX_TOOL_ROUNDS, cost_usd, run_analyst  # noqa: E402
from analyst_tools import run_tool, run_tool_with_chart  # noqa: E402
from database import seed_database, upsert_source_observations  # noqa: E402
from ingestion.models import SourceObservation  # noqa: E402
from market_seed import MARKET_SEED  # noqa: E402
from tests.support import use_fresh_database  # noqa: E402


def text_block(text: str) -> SimpleNamespace:
    return SimpleNamespace(type="text", text=text)


def tool_block(tool_id: str, name: str, tool_input: object) -> SimpleNamespace:
    return SimpleNamespace(type="tool_use", id=tool_id, name=name, input=tool_input)


def reply(*blocks: SimpleNamespace, stop: str = "end_turn") -> SimpleNamespace:
    return SimpleNamespace(
        content=list(blocks),
        stop_reason=stop,
        usage=SimpleNamespace(
            input_tokens=1_000,
            output_tokens=200,
            cache_creation_input_tokens=0,
            cache_read_input_tokens=3_000,
        ),
    )


class FakeStream:
    def __init__(self, message: SimpleNamespace) -> None:
        self.message = message

    def __enter__(self) -> "FakeStream":
        return self

    def __exit__(self, *exc: object) -> None:
        return None

    def __iter__(self):
        for block in self.message.content:
            if block.type == "text":
                yield SimpleNamespace(type="text", text=block.text)

    def get_final_message(self) -> SimpleNamespace:
        return self.message


class FakeClient:
    """Replays scripted replies and records what was sent."""

    def __init__(self, *replies: SimpleNamespace | Exception) -> None:
        self.replies = list(replies)
        self.requests: list[dict] = []
        self.messages = self

    def stream(self, **params: object) -> FakeStream:
        self.requests.append(params)
        next_reply = self.replies.pop(0)

        if isinstance(next_reply, Exception):
            raise next_reply

        return FakeStream(next_reply)


QUESTION = [{"role": "user", "content": "How is Phoenix doing?"}]


class AnalystTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.reset_database = use_fresh_database()
        seed_database(MARKET_SEED)

    def tearDown(self) -> None:
        self.reset_database()

    def test_tool_loop_runs_tools_and_streams_the_answer(self) -> None:
        client = FakeClient(
            reply(tool_block("t1", "search_markets", {"query": "phoenix"}), stop="tool_use"),
            reply(text_block("Phoenix rents are steady.")),
        )

        events = list(run_analyst(QUESTION, client))
        kinds = [event["type"] for event in events]

        self.assertEqual(kinds, ["tool", "tool_done", "text", "done"])
        self.assertEqual(events[0]["label"], "Searching markets")
        self.assertTrue(events[1]["ok"])
        self.assertEqual(events[-1]["stopReason"], "end_turn")

        # The second request carries the assistant turn and the tool result.
        followup = client.requests[1]["messages"]
        self.assertEqual(followup[1]["role"], "assistant")
        result = followup[2]["content"][0]
        self.assertEqual(result["tool_use_id"], "t1")
        self.assertIn("phoenix-az", result["content"])
        self.assertNotIn("is_error", result)

    def test_recorded_examples_keep_lookups_and_text(self) -> None:
        from record_examples import QUESTIONS, record

        client = FakeClient(
            reply(tool_block("t1", "search_markets", {"query": "phoenix"}), stop="tool_use"),
            reply(text_block("Phoenix rents "), text_block("are steady.")),
        )
        example = record("How is Phoenix?", client)

        self.assertEqual([part["kind"] for part in example["parts"]], ["tool", "text"])
        tool = example["parts"][0]
        self.assertEqual((tool["name"], tool["label"], tool["ok"]), ("search_markets", "Searching markets", True))
        self.assertIn("phoenix-az", tool["result"])
        self.assertEqual(example["parts"][1]["text"], "Phoenix rents are steady.")

        # The page's suggestion cards look examples up by exact question text.
        page = (Path(__file__).resolve().parents[2] / "src" / "pages" / "AskPage.tsx").read_text()
        for question in QUESTIONS:
            self.assertIn(json.dumps(question)[1:-1].replace("\\'", "'"), page.replace("\\'", "'"))

    def test_recording_refuses_a_failed_answer(self) -> None:
        from record_examples import record

        with self.assertRaises(RuntimeError):
            record("Hi", FakeClient(reply(stop="refusal")))

    def test_request_uses_caching_and_streaming_tools(self) -> None:
        client = FakeClient(reply(text_block("Hi.")))
        list(run_analyst(QUESTION, client))
        request = client.requests[0]

        self.assertEqual(request["model"], analyst.MODEL)
        self.assertEqual(request["cache_control"], {"type": "ephemeral"})
        self.assertTrue(all(tool["eager_input_streaming"] for tool in request["tools"]))

    def test_bad_tool_input_goes_back_as_an_error(self) -> None:
        client = FakeClient(
            reply(tool_block("t1", "get_market", {"market_id": "atlantis-xx"}), stop="tool_use"),
            reply(text_block("That city is not in the catalog.")),
        )

        events = list(run_analyst(QUESTION, client))
        result = client.requests[1]["messages"][2]["content"][0]

        self.assertFalse(events[1]["ok"])
        self.assertTrue(result["is_error"])
        self.assertIn("search_markets", result["content"])

    def test_round_limit_forces_an_answer_with_tools_off(self) -> None:
        looping = [
            reply(tool_block(f"t{i}", "get_mortgage_rate", {}), stop="tool_use")
            for i in range(MAX_TOOL_ROUNDS)
        ]
        client = FakeClient(*looping, reply(text_block("Here is what I found.")))
        events = list(run_analyst(QUESTION, client))

        self.assertEqual(sum(1 for e in events if e["type"] == "tool"), MAX_TOOL_ROUNDS)
        self.assertNotIn("tool_choice", client.requests[0])
        self.assertEqual(client.requests[-1]["tool_choice"], {"type": "none"})
        self.assertEqual(events[-2], {"type": "text", "text": "Here is what I found."})
        self.assertTrue(events[-1]["budgetReached"])
        self.assertEqual(events[-1]["stopReason"], "end_turn")

    def test_lookup_budget_caps_parallel_calls(self) -> None:
        many = [tool_block(f"t{i}", "get_mortgage_rate", {}) for i in range(MAX_TOOL_CALLS + 3)]
        client = FakeClient(reply(*many, stop="tool_use"), reply(text_block("Answer.")))
        events = list(run_analyst(QUESTION, client))
        results = client.requests[1]["messages"][2]["content"]

        self.assertEqual(sum(1 for e in events if e["type"] == "tool"), MAX_TOOL_CALLS)
        # Every call gets a result; the over-budget ones say to stop.
        self.assertEqual(len(results), MAX_TOOL_CALLS + 3)
        self.assertTrue(all(r.get("is_error") for r in results[MAX_TOOL_CALLS:]))
        self.assertIn("budget", results[-1]["content"])
        self.assertEqual(client.requests[1]["tool_choice"], {"type": "none"})
        self.assertEqual(events[-1]["lookups"], MAX_TOOL_CALLS)

    def test_refusal_and_truncated_tool_call(self) -> None:
        refused = list(run_analyst(QUESTION, FakeClient(reply(stop="refusal"))))
        truncated = list(
            run_analyst(
                QUESTION,
                FakeClient(reply(tool_block("t1", "get_market", {"market_id": "pho"}), stop="max_tokens")),
            )
        )

        self.assertIn("can't help", refused[0]["text"])
        self.assertEqual(refused[-1]["stopReason"], "refusal")
        self.assertEqual(truncated[0]["type"], "error")
        self.assertFalse(any(event["type"] == "tool" for event in truncated))

    def test_api_errors_become_friendly_messages(self) -> None:
        request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
        events = list(run_analyst(QUESTION, FakeClient(anthropic.APIConnectionError(request=request))))

        self.assertEqual(events[0]["type"], "error")
        self.assertIn("Could not reach", events[0]["message"])
        self.assertEqual(events[-1]["type"], "done")

    def test_usage_and_cost_are_totalled(self) -> None:
        client = FakeClient(
            reply(tool_block("t1", "get_mortgage_rate", {}), stop="tool_use"),
            reply(text_block("Done.")),
        )
        done = list(run_analyst(QUESTION, client))[-1]

        self.assertEqual(done["usage"], {"input": 2_000, "output": 400, "cache_write": 0, "cache_read": 6_000})
        # 2,000 x $0.10 + 400 x $0.50 + 6,000 x $0.01, per million tokens
        self.assertAlmostEqual(done["costUsd"], 0.00046)
        self.assertEqual(cost_usd({"input": 0, "output": 0, "cache_write": 0, "cache_read": 0}), 0)


def load_history() -> None:
    """A little Zillow history for Phoenix and two weeks of mortgage rates."""
    observations = [
        SourceObservation("zillow", metric, "1", "Phoenix", "city", "AZ", day, value)
        for metric, day, value in [
            ("zhvi", "2019-01-31", 250_000), ("zhvi", "2020-01-31", 300_000), ("zhvi", "2021-01-31", 400_000),
            ("zori", "2019-01-31", 1_250), ("zori", "2020-01-31", 1_500), ("zori", "2021-01-31", 1_600),
        ]
    ] + [
        SourceObservation("fred", "mortgageRate30", "US", "United States", "country", "US", day, value)
        for day, value in [("2021-01-07", 2.65), ("2021-01-14", 2.79)]
    ]
    upsert_source_observations(observations)


class ChartToolTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.reset_database = use_fresh_database()
        seed_database(MARKET_SEED)
        load_history()

    def tearDown(self) -> None:
        self.reset_database()

    def test_the_model_gets_a_summary_and_the_browser_gets_the_chart(self) -> None:
        content, is_error, chart = run_tool_with_chart(
            "chart_history", {"metric": "homeValue", "market_ids": ["phoenix-az"], "start_year": 2020}
        )
        summary = json.loads(content)

        self.assertFalse(is_error)
        self.assertNotIn("_chart", summary)
        self.assertNotIn("points", content)  # no monthly values in the model's copy
        line = summary["series"][0]
        self.assertEqual(line["start"], {"month": "2020-01", "value": 300_000})
        self.assertEqual(line["latest"], {"month": "2021-01", "value": 400_000})
        self.assertEqual(line["changePercent"], 33.3)
        self.assertEqual(chart["series"], [{"key": "phoenix-az", "name": "Phoenix, AZ"}])
        self.assertEqual(chart["points"], [
            {"month": "2020-01", "phoenix-az": 300_000},
            {"month": "2021-01", "phoenix-az": 400_000},
        ])
        # run_tool, used everywhere else, drops the chart the same way.
        self.assertEqual(run_tool("chart_history", {"metric": "homeValue", "market_ids": ["phoenix-az"],
                                                    "start_year": 2020})[0], content)

    def test_rent_to_price_and_mortgage_rate(self) -> None:
        _, _, ratio = run_tool_with_chart("chart_history", {"metric": "rentToPrice", "market_ids": ["phoenix-az"],
                                                           "start_year": 2019})
        _, _, rate = run_tool_with_chart("chart_history", {"metric": "mortgageRate", "start_year": 2021})

        self.assertEqual(ratio["points"][0], {"month": "2019-01", "phoenix-az": 6.0})  # 1,250 x 12 / 250,000
        self.assertEqual(ratio["unit"], "percent")
        self.assertEqual(rate["points"], [{"month": "2021-01", "mortgageRate": 2.72}])  # monthly average

    def test_bad_requests_are_errors_for_the_model(self) -> None:
        cases = [
            {"metric": "vibes", "market_ids": ["phoenix-az"]},
            {"metric": "rent"},
            {"metric": "rent", "market_ids": ["phoenix-az"] * 5},
            {"metric": "rent", "market_ids": ["atlantis-xx"]},
            {"metric": "rent", "market_ids": ["phoenix-az"], "start_year": 1990},
            {"metric": "rent", "market_ids": ["tucson-az"]},  # no history loaded
        ]

        for args in cases:
            with self.subTest(args=args):
                content, is_error, chart = run_tool_with_chart("chart_history", args)
                self.assertTrue(is_error)
                self.assertIsNone(chart)
                self.assertIn("error", json.loads(content))

        content, _, _ = run_tool_with_chart("chart_history", {"metric": "rent", "market_ids": ["tucson-az"]})
        self.assertIn("starts in 2015", content)

    def test_the_analyst_streams_the_chart_after_its_lookup(self) -> None:
        client = FakeClient(
            reply(tool_block("t1", "chart_history", {"metric": "rent", "market_ids": ["phoenix-az"],
                                                     "start_year": 2019}), stop="tool_use"),
            reply(text_block("Phoenix rent rose 28%.")),
        )
        events = list(run_analyst(QUESTION, client))

        self.assertEqual([e["type"] for e in events], ["tool", "tool_done", "chart", "text", "done"])
        self.assertEqual(events[0]["label"], "Drawing a chart")
        self.assertEqual(events[2]["id"], "t1")
        self.assertEqual(len(events[2]["chart"]["points"]), 3)
        sent_back = client.requests[1]["messages"][2]["content"][0]["content"]
        self.assertNotIn("points", sent_back)

    def test_recorded_examples_keep_charts(self) -> None:
        from record_examples import record

        client = FakeClient(
            reply(tool_block("t1", "chart_history", {"metric": "rent", "market_ids": ["phoenix-az"],
                                                     "start_year": 2019}), stop="tool_use"),
            reply(text_block("Up 28%.")),
        )
        example = record("Chart Phoenix rent", client)

        self.assertEqual([part["kind"] for part in example["parts"]], ["tool", "chart", "text"])
        self.assertEqual(example["parts"][1]["chart"]["metric"], "rent")
        self.assertIn("recordedAt", example)


class AnalystToolsTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.reset_database = use_fresh_database()
        seed_database(MARKET_SEED)

    def tearDown(self) -> None:
        self.reset_database()

    def run_json(self, name: str, args: object) -> tuple[dict, bool]:
        content, is_error = run_tool(name, args)
        return json.loads(content), is_error

    def test_rank_markets_covers_a_whole_state(self) -> None:
        ranked, _ = self.run_json("rank_markets", {"metric": "typicalHomeValue", "state": "az", "order": "lowest"})
        searched, _ = self.run_json("search_markets", {"query": "", "state": "AZ", "limit": 25})

        self.assertEqual(ranked["state"], "AZ")
        self.assertEqual([m["id"] for m in ranked["markets"]], ["tucson-az", "phoenix-az"])
        self.assertEqual({m["id"] for m in searched["markets"]}, {"phoenix-az", "tucson-az"})
        bad, is_error = self.run_json("rank_markets", {"metric": "vibes"})
        self.assertTrue(is_error)

    def test_market_tools(self) -> None:
        found, _ = self.run_json("search_markets", {"query": "phoenix", "limit": 3})
        detail, _ = self.run_json("get_market", {"market_id": "phoenix-az"})
        compared, _ = self.run_json("compare_markets", {"market_ids": ["phoenix-az", "tucson-az"]})

        self.assertEqual(found["markets"][0]["id"], "phoenix-az")
        self.assertIn("source", detail["typicalHomeValue"])
        self.assertEqual(len(compared["markets"]), 2)

    def test_deal_and_scenario_tools(self) -> None:
        deals, _ = self.run_json("find_deals", {"limit": 2, "mortgage_rate_percent": 6.5})
        scenario, _ = self.run_json(
            "run_investment_scenario",
            {"purchase_price": 200_000, "monthly_rent": 1_800, "vacancy_percent": 0, "annual_insurance": 0},
        )

        self.assertEqual(deals["assumptions"]["mortgage_rate_percent"], 6.5)
        self.assertEqual(len(deals["deals"]), 2)
        # An explicit 0 is kept, not replaced by the default.
        self.assertEqual(scenario["inputs"]["vacancy_percent"], 0)
        self.assertEqual(scenario["inputs"]["insurance_annual"], 0)

    def test_forecast_rate_and_status_tools(self) -> None:
        forecast, _ = self.run_json("get_forecast", {"market_id": "tucson-az", "months": 2})
        rate, _ = self.run_json("get_mortgage_rate", {})
        status, _ = self.run_json("get_data_status", {})

        self.assertEqual(len(forecast["projection"]), 2)
        self.assertFalse(rate["available"])  # nothing loaded in a fresh database
        self.assertEqual(status["marketsInCatalog"], 4)

    def test_invalid_inputs_are_errors_for_the_model(self) -> None:
        cases = [
            ("compare_markets", {"market_ids": ["phoenix-az"]}),
            ("find_deals", {"sort": "vibes"}),
            ("run_investment_scenario", {"purchase_price": "lots", "monthly_rent": 1_000}),
            ("get_market", {}),
            ("no_such_tool", {}),
            ("get_market", ["not", "an", "object"]),
        ]

        for name, args in cases:
            with self.subTest(name=name, args=args):
                result, is_error = self.run_json(name, args)
                self.assertTrue(is_error)
                self.assertIn("error", result)


if __name__ == "__main__":
    unittest.main()
