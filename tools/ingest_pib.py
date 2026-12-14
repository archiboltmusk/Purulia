#!/usr/bin/env python3
"""
Starter ingester for Minister Accountability Tracker (India).
Outputs structured JSON records marked `pending_verification` with mandatory
`source_url` and `verbatim_quote`.
"""
import json
import sys
from datetime import date


def build_statement_record(
    *,
    minister: str,
    topic: str,
    claim_type: str,
    source_url: str,
    verbatim_quote: str,
    statement_date: str | None = None,
) -> dict:
    if claim_type not in {"promise", "denial", "statistic", "commitment"}:
        raise ValueError(f"Invalid claim_type: {claim_type}")
    if not source_url.startswith("http"):
        raise ValueError("source_url must be a valid HTTP(S) URL")
    if not verbatim_quote.strip():
        raise ValueError("verbatim_quote cannot be empty")

    return {
        "minister": minister.strip(),
        "date": statement_date or date.today().isoformat(),
        "topic": topic.strip(),
        "claim_type": claim_type,
        "source_url": source_url.strip(),
        "verbatim_quote": verbatim_quote.strip(),
        "status": "pending_verification",
    }


if __name__ == "__main__":
    sample = build_statement_record(
        minister="Sample Union Minister",
        topic="Rural Electrification",
        claim_type="commitment",
        source_url="https://sansad.in/",
        verbatim_quote="All remaining habitations will be covered within the current financial year.",
    )
    json.dump([sample], sys.stdout, indent=2)
    print()
