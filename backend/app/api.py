"""HTTP API. Serves stored results only; nothing is calculated during a request."""

import sqlite3
from collections.abc import Iterator
from contextlib import closing
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Path, Query
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as NotFound

from app import backtest, config, db, forecast
from app.checks import CATALOGUE

app = FastAPI(title="Supply risk API")
NOT_READY = "No results yet. Run `make data`, then reload."
HISTORY_DAYS = 42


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
        conn.execute("SELECT 1 FROM range_checks LIMIT 1")  # missing if an older version made the file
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


@app.get("/api/forecasts/{product}")
def forecasts(conn: Conn, product: Annotated[str, Path(pattern=r"^P\d{3}$")]) -> dict:
    """Recent orders, the 14-day forecast with its likely range, and the cases if orders have jumped."""
    run = _run(conn)
    warehouses = [dict(row) for row in conn.execute(
        "SELECT * FROM risk_results WHERE product_id = ? "
        "ORDER BY short_units DESC, days_of_stock IS NULL, days_of_stock, warehouse_id", (product,))]
    if not warehouses:
        raise HTTPException(404, f"Product {product} is not in the data.")

    for warehouse in warehouses:
        pair = (warehouse.pop("product_id"), warehouse["warehouse_id"])
        where = "WHERE product_id = ? AND warehouse_id = ?"
        warehouse["history"] = [dict(row) for row in conn.execute(
            f"SELECT date, customer_orders AS orders FROM demand_inventory {where} "
            "AND date > date(?, ?) ORDER BY date", (*pair, run["as_of"], f"-{HISTORY_DAYS} days"))]
        warehouse["forecast"] = [dict(row) for row in conn.execute(
            f"SELECT date, units, low, high FROM forecasts {where} ORDER BY date", pair)]
        warehouse["cases"] = [dict(row) for row in conn.execute(
            f"SELECT name, expected_orders, short_units, days_of_stock, lasts_through, level "
            f"FROM case_results {where} ORDER BY expected_orders", pair)]

    jump = conn.execute("SELECT ratio FROM jumps WHERE product_id = ?", (product,)).fetchone()
    return {
        "product_id": product,
        "as_of": run["as_of"],
        "method": run["method"],
        "shortage_days": config.SHORTAGE_DAYS,
        "forecast_days": config.FORECAST_DAYS,
        "jump_ratio": jump["ratio"] if jump else None,
        "case_meanings": forecast.CASES if jump else {},
        "warehouses": warehouses,
    }


@app.get("/api/evaluation")
def evaluation(conn: Conn) -> dict:
    """How the forecast did on past weeks, next to the other methods we tried."""
    run = _run(conn)
    weeks = [row["week"] for row in conn.execute("SELECT DISTINCT week FROM backtest_errors ORDER BY week")]
    error = "SUM(abs_error) / SUM(actual) AS error, SUM(error) / SUM(actual) AS bias"
    methods = [dict(row) for row in conn.execute(
        f"SELECT method AS name, {error} FROM backtest_errors GROUP BY method ORDER BY 2")]
    for method in methods:
        method["chosen"] = method["name"] == run["method"]
        method["weeks"] = [row["error"] for row in conn.execute(
            f"SELECT {error} FROM backtest_errors WHERE method = ? GROUP BY week ORDER BY week", (method["name"],))]

    jumped = []
    for jump in conn.execute("SELECT * FROM jumps ORDER BY product_id").fetchall():
        rows = [dict(row) for row in conn.execute(
            f"""SELECT method AS name, {error},
                       SUM(CASE WHEN week = ? THEN abs_error END) / SUM(CASE WHEN week = ? THEN actual END) AS last_week_error
                FROM backtest_errors WHERE product_id = ? GROUP BY method ORDER BY 2""",
            (weeks[-1], weeks[-1], jump["product_id"]))]
        jumped.append({"product_id": jump["product_id"], "ratio": jump["ratio"], "methods": rows,
                       "range": _range_check(conn, "WHERE product_id = ? AND week = ?", (jump["product_id"], weeks[-1]))})
    return {
        "weeks": weeks,
        "methods": methods,
        "range_share": round(backtest.RANGE[1] - backtest.RANGE[0], 2),
        "range": _range_check(conn),
        "jumped": jumped,
    }


def _range_check(conn: sqlite3.Connection, where: str = "", values: tuple = ()) -> dict:
    row = conn.execute(f"SELECT SUM(inside) AS inside, SUM(checked) AS checked FROM range_checks {where}", values)
    return dict(row.fetchone())


class WebApp(StaticFiles):
    """Serve the built pages. Addresses like /evidence belong to the page, so they get index.html."""

    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except NotFound as error:
            is_page = "." not in path.rsplit("/", 1)[-1] and not path.startswith("api")
            if error.status_code != 404 or not is_page:
                raise
            return await super().get_response("index.html", scope)


# In the demo, one server gives both the API and the built web app.
_web = config.ROOT / "frontend" / "dist"
if _web.is_dir():
    app.mount("/", WebApp(directory=_web, html=True), name="web")
