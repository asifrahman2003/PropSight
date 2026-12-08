# File: backend/record_examples.py
# Author: Asifur Rahman
# Purpose: Records real analyst answers for the Ask page's suggested questions.

"""Record real analyst answers for the Ask page's example questions.

    npm run record:examples          (needs ANTHROPIC_API_KEY; about $0.01-0.02)
    npm run record:examples -- --only "Chart typical rents..."   (re-record one)

Each suggested question is asked once, against the current database, and the
answer is saved with its data lookups to src/data/analystExamples.json. The
Ask page shows these instantly, so visitors can see the analyst work without
using their guest questions. Re-record after a data refresh to keep the
numbers current; the page shows the recording date.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from analyst import MODEL, agent_available, run_analyst

OUTPUT = Path(__file__).resolve().parent.parent / "src" / "data" / "analystExamples.json"

# Keep in step with SUGGESTIONS in src/pages/AskPage.tsx: a card shows the
# saved answer whose question matches its text exactly.
QUESTIONS = [
    "Which 5 cities cash-flow best right now with 25% down?",
    "Chart rents in Austin, Dallas and San Antonio since 2015.",
    "What's the 3-month forecast for Phoenix, and how accurate has it been?",
    "Where in Florida are renters most cost-burdened?",
]


def record(question: str, client: Any | None = None) -> dict[str, Any]:
    """Ask one question; return the answer in the shape the Ask page shows."""
    parts: list[dict[str, Any]] = []
    tools: dict[str, dict[str, Any]] = {}
    done: dict[str, Any] = {}

    for event in run_analyst([{"role": "user", "content": question}], client):
        kind = event["type"]

        if kind == "text":
            if parts and parts[-1]["kind"] == "text":
                parts[-1]["text"] += event["text"]
            else:
                parts.append({"kind": "text", "text": event["text"]})
        elif kind == "tool":
            tool = {
                "kind": "tool",
                "id": event["id"],
                "name": event["name"],
                "label": event["label"],
                "input": event["input"],
                "ok": False,
            }
            tools[event["id"]] = tool
            parts.append(tool)
        elif kind == "tool_done":
            tools[event["id"]].update(ok=event["ok"], result=event.get("result"))
        elif kind == "chart":
            parts.append({"kind": "chart", "id": event["id"], "chart": event["chart"]})
        elif kind == "error":
            raise RuntimeError(f"{question!r} failed: {event['message']}")
        elif kind == "done":
            done = event

    if done.get("stopReason") != "end_turn":
        raise RuntimeError(f"{question!r} ended with {done.get('stopReason')!r}")

    return {
        "question": question,
        "parts": parts,
        "costUsd": done["costUsd"],
        "recordedAt": datetime.now(UTC).date().isoformat(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--only", help="Re-record just this question; keep the other saved answers.")
    args = parser.parse_args()

    if not agent_available():
        sys.exit("ANTHROPIC_API_KEY is not set.")

    if args.only and args.only not in QUESTIONS:
        sys.exit(f"Not one of the suggested questions: {args.only!r}")

    examples = []

    for question in [args.only] if args.only else QUESTIONS:
        print(f"Asking: {question}", file=sys.stderr)
        example = record(question)
        lookups = sum(part["kind"] == "tool" for part in example["parts"])
        print(f"  {lookups} lookups, ${example['costUsd']:.4f}", file=sys.stderr)
        examples.append(example)

    spent = sum(example["costUsd"] for example in examples)

    if args.only and OUTPUT.exists():
        # Keep the other saved answers, in the order of QUESTIONS.
        previous = json.loads(OUTPUT.read_text())
        # Older files dated the whole set; carry that date onto each kept answer.
        saved = {e["question"]: {"recordedAt": previous.get("recordedAt"), **e} for e in previous.get("examples", [])}
        saved.update({e["question"]: e for e in examples})
        examples = [saved[q] for q in QUESTIONS if q in saved]

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        json.dumps(
            {
                "recordedAt": datetime.now(UTC).date().isoformat(),
                "model": MODEL,
                "examples": examples,
            },
            indent=2,
        )
        + "\n"
    )
    print(f"Saved {len(examples)} examples to {OUTPUT} (this run ${spent:.4f})", file=sys.stderr)


if __name__ == "__main__":
    main()
