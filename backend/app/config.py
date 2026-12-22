"""Settings and planning assumptions. Paths can be changed with environment variables."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def dataset_path() -> Path:
    return Path(os.environ.get("DATASET_PATH", ROOT / "data" / "supply_chain_dataset.xlsx"))


def database_path() -> Path:
    return Path(os.environ.get("DATABASE_PATH", ROOT / "data" / "supply.db"))


# Shortages are measured over the next 7 days. Forecasts run to 14 so we can see
# when stock lasting longer than a week runs out.
SHORTAGE_DAYS = 7
FORECAST_DAYS = 14

# A level applies when stock lasts fewer than this many days. Agreed with the team; not from the brief.
RISK_LEVELS = [("Critical", 2), ("High", 7), ("Watch", 14)]

# Days of delay a supplier has reported, by supplier and product. Used only while the source
# document is current. We plan with the longest delay.
SUPPLIER_DELAYS = {("S201", "P101"): {"days": (8, 12), "source": "DOC-004"}}

# What a supplier has offered, with its lead time in days after it accepts an order.
SUPPLIER_OFFERS = {("S206", "P101"): {"days": (4, 9), "premium": 0.25, "sources": ["DOC-006", "DOC-019"]}}
NO_FIRM_DATE = {("S201", "P101"): ["DOC-011"]}
PURCHASE_RULES = ["DOC-003", "DOC-017"]

# Moving stock between warehouses. A warehouse keeps this many days of high orders before it
# sends any out. Agreed with the team, because DOC-007 asks for a buffer but gives no number.
TRANSFER_DAYS = 5
TRANSFER_SOURCE = "DOC-001"
TRANSFER_KEEPS_DAYS = 14
STOCK_RULES = {"WH-NORTH": "DOC-007", "WH-WEST": "DOC-020"}
WEEKDAY_ONLY = {"WH-SOUTH": "DOC-008"}

# The brief and DOC-012 say "within seven days" without an exact date. DOC-012 is dated
# 27 Sep, so we read the deadline as 4 Oct at the latest.
PRIORITY_ORDER = {
    "product_id": "P101",
    "source": "DOC-012",
    "due_by": "2026-10-04",
    "due_by_is_assumed": True,
}
