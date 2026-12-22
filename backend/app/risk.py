"""Compare stock on hand with expected orders, day by day."""

from collections.abc import Sequence
from dataclasses import dataclass

from app.config import RISK_LEVELS


@dataclass(frozen=True)
class Risk:
    expected_orders: float
    short_units: float
    days_of_stock: float | None  # None means stock outlasts the forecast
    full_days: int | None  # whole days covered; None means stock outlasts the forecast
    level: str


def assess(stock: float, daily_orders: Sequence[float], shortage_days: int) -> Risk:
    """Assumes nothing new arrives. Unmet orders are lost, not carried over."""
    if stock < 0:
        raise ValueError("Stock cannot be negative.")
    if shortage_days > len(daily_orders):
        raise ValueError("The forecast must cover the shortage period.")
    expected = float(sum(daily_orders[:shortage_days]))
    days = _days_of_stock(stock, daily_orders)
    return Risk(
        expected_orders=expected,
        short_units=max(0.0, expected - stock),
        days_of_stock=days,
        full_days=None if days is None else int(days),
        level=_level(days),
    )


def _days_of_stock(stock: float, daily_orders: Sequence[float]) -> float | None:
    left = float(stock)
    for day, orders in enumerate(daily_orders):
        if orders > left:
            return day + left / orders
        left -= orders
    return None


def _level(days: float | None) -> str:
    if days is not None:
        for name, limit in RISK_LEVELS:
            if days < limit:
                return name
    return "OK"
