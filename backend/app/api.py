"""HTTP API. Serves stored results only; nothing is calculated during a request."""

import sqlite3
from collections.abc import Iterator
from contextlib import closing
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles

from app import config, db
from app.checks import CATALOGUE

app = FastAPI(title="Supply risk API")
NOT_READY = "No results yet. Run `make data`, then reload."


def connection() -> Iterator[sqlite3.Connection]:
    try:
        conn = db.connect_readonly(config.database_path())
    except sqlite3.OperationalError as error:
        raise HTTPException(503, NOT_READY) from error
    with closing(conn):
        yield conn


Conn = Annotated[sqlite3.Connection, Depends(connection)]


def _run(conn: sqlite3.Connection) -> sqlite3.Row:
    try:
        run = conn.execute("SELECT * FROM analysis_run").fetchone()
    except sqlite3.OperationalError as error:
        raise HTTPException(503, NOT_READY) from error
    if run is None:
        raise HTTPException(503, NOT_READY)
    return run


@app.get("/api/health")
def health(conn: Conn) -> dict:
    return {"status": "ok", "as_of": _run(conn)["as_of"]}


@app.get("/api/risks")
def risks(
    conn: Conn,
    product: Annotated[str | None, Query(pattern=r"^P\d{3}$")] = None,
    level: Literal["Critical", "High", "Watch", "OK"] | None = None,
) -> dict:
    """Products ranked by 7-day shortage, then by its value. Each lists its warehouses, worst first."""
    run = _run(conn)
    rows = [dict(row) for row in conn.execute(
        "SELECT * FROM risk_results ORDER BY short_units DESC, days_of_stock IS NULL, days_of_stock, warehouse_id"
    )]
    if product and not any(row["product_id"] == product for row in rows):
        raise HTTPException(404, f"Product {product} is not in the data.")

    groups: dict[str, list[dict]] = {}
    for row in rows:
        groups.setdefault(row.pop("product_id"), []).append(row)
    products = [
        {
            "product_id": product_id,
            "short_units": sum(w["short_units"] for w in warehouses),
            "short_value_inr": sum(w["short_value_inr"] for w in warehouses),
            "stock": sum(w["stock"] for w in warehouses),
            "warehouses": [w for w in warehouses if level in (None, w["level"])],
        }
        for product_id, warehouses in groups.items()
        if product in (None, product_id)
    ]
    products = [p for p in products if p["warehouses"]]
    products.sort(key=lambda p: (-p["short_units"], -p["short_value_inr"], p["product_id"]))

    order = config.PRIORITY_ORDER
    known = conn.execute(
        "SELECT 1 FROM documents WHERE document_id = ? AND status = 'Current'", (order["source"],)
    ).fetchone()
    return {
        "as_of": run["as_of"],
        "method": run["method"],
        "shortage_days": config.SHORTAGE_DAYS,
        "forecast_days": config.FORECAST_DAYS,
        "priority_order": order if known else None,
        "products": products,
    }


@app.get("/api/data-issues")
def data_issues(conn: Conn) -> dict:
    """Problems found in the supplied data, grouped by type."""
    _run(conn)
    found: dict[str, list[dict]] = {}
    for row in conn.execute("SELECT code, record, detail FROM data_issues ORDER BY id"):
        found.setdefault(row["code"], []).append({"record": row["record"], "detail": row["detail"]})
    return {"issues": [
        {"code": code, "title": title, "action": action, "count": len(found[code]), "records": found[code]}
        for code, (title, action) in CATALOGUE.items() if code in found
    ]}


# In the demo, one server gives both the API and the built web app.
_web = config.ROOT / "frontend" / "dist"
if _web.is_dir():
    app.mount("/", StaticFiles(directory=_web, html=True), name="web")
