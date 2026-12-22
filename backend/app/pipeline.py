"""Load the workbook and calculate results. Run with: python -m app.pipeline"""

import hashlib
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from app import config, db
from app.checks import find_issues
from app.forecast import METHOD, forecast_daily
from app.ingest import Dataset, IngestError, read_workbook
from app.risk import assess


def run(dataset: Path, database: Path) -> dict[str, int]:
    """Replace everything in the database in one step. If anything fails, the old data stays."""
    data = read_workbook(dataset)
    issues = find_issues(data)
    forecast = forecast_daily(data.demand, config.FORECAST_DAYS)
    today = data.demand.Date.max()
    risks = _risk_rows(data, forecast, today)
    digest = hashlib.sha256(dataset.read_bytes()).hexdigest()

    conn = db.connect(database)
    try:
        with conn:
            for table in db.TABLES:
                conn.execute(f"DELETE FROM {table}")
            _insert(conn, "demand_inventory", data.demand)
            _insert(conn, "purchase_orders", data.orders)
            _insert(conn, "documents", data.documents)
            _insert(conn, "forecasts", forecast)
            conn.executemany("INSERT INTO data_issues (code, record, detail) VALUES (?, ?, ?)", issues)
            conn.executemany("INSERT INTO risk_results VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", risks)
            conn.execute(
                "INSERT INTO analysis_run VALUES (1, ?, ?, ?, ?)",
                (f"{today:%Y-%m-%d}", METHOD, digest, datetime.now(timezone.utc).isoformat(timespec="seconds")),
            )
        return {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in db.TABLES}
    finally:
        conn.close()


def _risk_rows(data: Dataset, forecast: pd.DataFrame, today: pd.Timestamp) -> list[tuple]:
    latest = data.demand[data.demand.Date == today]
    daily = forecast.sort_values("Date").groupby(["Product_ID", "Warehouse_ID"]).Units.apply(list)
    rows = []
    for row in latest.itertuples():
        risk = assess(row.Closing_Stock, daily[(row.Product_ID, row.Warehouse_ID)], config.SHORTAGE_DAYS)
        covered = f"{today + timedelta(days=risk.full_days):%Y-%m-%d}" if risk.full_days else None
        rows.append((
            row.Product_ID, row.Warehouse_ID, int(row.Closing_Stock), risk.expected_orders, risk.short_units,
            risk.short_units * float(row.Unit_Price_INR), risk.days_of_stock, covered, risk.level,
        ))
    return rows


def _insert(conn: sqlite3.Connection, table: str, frame: pd.DataFrame) -> None:
    out = frame.copy()
    for column in out.select_dtypes("datetime"):
        out[column] = out[column].dt.strftime("%Y-%m-%d")
    columns = [c.lower() for c in out.columns]
    rows = out.astype(object).where(out.notna(), None).itertuples(index=False, name=None)
    marks = ", ".join("?" * len(columns))
    conn.executemany(f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({marks})", rows)


def main() -> int:
    try:
        counts = run(config.dataset_path(), config.database_path())
    except (IngestError, ValueError) as error:
        print(f"Could not load the data. {error}", file=sys.stderr)
        return 1
    for table, count in counts.items():
        print(f"{table:<18}{count:>6}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
