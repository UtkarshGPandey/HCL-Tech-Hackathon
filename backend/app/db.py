"""SQLite schema and connections."""

import sqlite3
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS demand_inventory (
    date TEXT NOT NULL,
    product_id TEXT NOT NULL,
    warehouse_id TEXT NOT NULL,
    customer_orders INTEGER,             -- NULL means missing, never zero
    units_sold INTEGER NOT NULL,
    opening_stock INTEGER NOT NULL,
    units_received INTEGER,              -- NULL means missing, never zero
    closing_stock INTEGER NOT NULL,
    unit_price_inr REAL NOT NULL,
    promotion_flag INTEGER NOT NULL,
    notes TEXT,
    PRIMARY KEY (date, product_id, warehouse_id)
);
CREATE TABLE IF NOT EXISTS purchase_orders (
    po_id TEXT PRIMARY KEY,
    supplier_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    warehouse_id TEXT NOT NULL,
    order_date TEXT NOT NULL,
    promised_date TEXT NOT NULL,
    actual_delivery_date TEXT,
    ordered_units INTEGER NOT NULL,
    delivered_units INTEGER,
    unit_cost_inr REAL NOT NULL,
    delivery_status TEXT NOT NULL,
    supplier_notice_ref TEXT
);
CREATE TABLE IF NOT EXISTS documents (
    document_id TEXT PRIMARY KEY,
    document_type TEXT NOT NULL,
    title TEXT NOT NULL,
    effective_date TEXT NOT NULL,
    product_or_supplier TEXT NOT NULL,
    status TEXT NOT NULL,
    document_text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS data_issues (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL,
    record TEXT NOT NULL,
    detail TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS analysis_run (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    as_of TEXT NOT NULL,
    method TEXT NOT NULL,
    dataset_sha256 TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS forecasts (
    product_id TEXT NOT NULL,
    warehouse_id TEXT NOT NULL,
    date TEXT NOT NULL,
    units REAL NOT NULL,
    PRIMARY KEY (product_id, warehouse_id, date)
);
CREATE TABLE IF NOT EXISTS risk_results (
    product_id TEXT NOT NULL,
    warehouse_id TEXT NOT NULL,
    stock INTEGER NOT NULL,
    expected_orders REAL NOT NULL,
    short_units REAL NOT NULL,
    short_value_inr REAL NOT NULL,
    days_of_stock REAL,                  -- NULL means longer than the forecast
    lasts_through TEXT,                  -- last day fully covered; NULL if none or beyond the forecast
    level TEXT NOT NULL,
    PRIMARY KEY (product_id, warehouse_id)
);
"""

TABLES = [
    "demand_inventory", "purchase_orders", "documents", "data_issues",
    "analysis_run", "forecasts", "risk_results",
]


def connect(path: Path) -> sqlite3.Connection:
    """Open for writing and create any missing tables."""
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def connect_readonly(path: Path) -> sqlite3.Connection:
    """Open for reading. Raises sqlite3.OperationalError if the file does not exist."""
    # FastAPI may open and use a connection in different threads. Each request has its own
    # connection and uses it one step at a time, so this is safe.
    conn = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn
