"""Checks the supplied dataset. Skipped where it is absent, because it is not in Git."""

from collections import Counter

import pytest

from app import backtest, config, pipeline
from app.checks import find_issues
from app.forecast import METHOD, jumps, order_table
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


def test_reported_accuracy():
    """The figures quoted in the docs and the pitch. Update them there if this fails."""
    orders = order_table(read_workbook(DATASET).demand)
    errors, checks, _ = backtest.run(orders)
    total = errors.groupby("method")[["abs_error", "actual"]].sum()
    share = (total.abs_error / total.actual).round(3).to_dict()
    assert share == {
        METHOD: 0.116, "Poisson regression (ML)": 0.121, "Gradient boosting (ML)": 0.122,
        "Average of the last 7 days": 0.137, "Same day last week": 0.148}
    assert (checks.inside.sum(), checks.checked.sum()) == (140, 180)


def test_only_p101_has_jumped_and_only_at_the_end():
    orders = order_table(read_workbook(DATASET).demand)
    found = {str(orders.index[n - 1].date()): list(jumps(orders.iloc[:n])) for n in range(35, len(orders) + 1)}
    assert {day: names for day, names in found.items() if names} == {
        "2026-09-25": ["P101"], "2026-09-26": ["P101"], "2026-09-27": ["P101"], "2026-09-28": ["P101"]}
