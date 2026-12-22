"""Hand-calculated examples. Orders are 10 a day unless stated."""

import pytest

from app.risk import assess

TEN = [10] * 14


@pytest.mark.parametrize("stock, short, days, full_days, level", [
    (0, 70, 0, 0, "Critical"),
    (19, 51, 1.9, 1, "Critical"),
    (20, 50, 2, 2, "High"),
    (69, 1, 6.9, 6, "High"),
    (70, 0, 7, 7, "Watch"),       # exactly covers the week, so nothing is short
    (139, 0, 13.9, 13, "Watch"),
    (140, 0, None, None, "OK"),   # outlasts the 14-day forecast
])
def test_levels_and_boundaries(stock, short, days, full_days, level):
    risk = assess(stock, TEN, 7)
    assert risk.expected_orders == 70
    assert risk.short_units == short
    assert risk.days_of_stock == (None if days is None else pytest.approx(days))
    assert risk.full_days == full_days
    assert risk.level == level


def test_busy_days_use_stock_faster():
    # 5 on day one leaves 10, which is half of day two's 20
    assert assess(15, [5, 20, 5, 5, 5, 5, 5], 7).days_of_stock == pytest.approx(1.5)


def test_no_orders_means_no_risk():
    risk = assess(0, [0] * 14, 7)
    assert (risk.short_units, risk.level) == (0, "OK")


def test_rejects_impossible_input():
    with pytest.raises(ValueError):
        assess(-1, TEN, 7)
    with pytest.raises(ValueError):
        assess(10, [10] * 3, 7)
