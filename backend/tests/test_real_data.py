"""Checks the supplied dataset. Skipped where it is absent, because it is not in Git."""

from collections import Counter

import pytest

from app import config, pipeline
from app.checks import find_issues
from app.ingest import read_workbook

DATASET = config.ROOT / "data" / "supply_chain_dataset.xlsx"
pytestmark = pytest.mark.skipif(not DATASET.is_file(), reason="supplied dataset not present")


def test_row_counts(database):
    counts = pipeline.run(DATASET, database)
    assert (counts["demand_inventory"], counts["purchase_orders"], counts["documents"]) == (2700, 540, 20)
    assert (counts["risk_results"], counts["forecasts"]) == (30, 420)


def test_known_problems_are_found():
    issues = find_issues(read_workbook(DATASET))
    count = Counter(code for code, _, _ in issues)
    assert count["missing_orders"] == 37
    assert count["missing_receipts"] == 22
    assert count["po_unconfirmed"] == 11
    assert count["document_superseded"] == 2
    assert count["stock_arithmetic"] == 0
    implied = [d for c, _, d in issues if c == "missing_receipts" and not d.endswith(" 0 units")]
    assert sorted(implied) == ["Stock change implies 217 units", "Stock change implies 240 units"]
