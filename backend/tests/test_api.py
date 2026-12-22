import sqlite3
from concurrent.futures import ThreadPoolExecutor

import pytest


def test_risks_are_ranked_and_match_hand_calculation(client):
    body = client.get("/api/risks").json()
    assert body["as_of"] == "2026-09-28"
    assert [p["product_id"] for p in body["products"]] == ["P108", "P101"]
    p108 = body["products"][0]
    assert p108["short_units"] == 125  # 70 with no stock, 55 with 15 in stock
    assert p108["short_value_inr"] == 12500
    assert [(w["warehouse_id"], w["short_units"], w["lasts_through"], w["level"]) for w in p108["warehouses"]] == [
        ("WH-NORTH", 70, None, "Critical"), ("WH-WEST", 55, "2026-09-29", "Critical")]
    west = body["products"][1]["warehouses"][0]
    assert (west["warehouse_id"], west["lasts_through"], west["level"]) == ("WH-WEST", "2026-10-07", "Watch")


def test_priority_order_is_marked_as_assumed(client, database):
    order = client.get("/api/risks").json()["priority_order"]
    assert (order["product_id"], order["source"], order["due_by_is_assumed"]) == ("P101", "DOC-012", True)
    with sqlite3.connect(database) as conn:
        conn.execute("UPDATE documents SET status = 'Superseded' WHERE document_id = 'DOC-012'")
    assert client.get("/api/risks").json()["priority_order"] is None


def test_filters(client):
    assert [p["product_id"] for p in client.get("/api/risks?product=P101").json()["products"]] == ["P101"]
    critical = client.get("/api/risks?level=Critical").json()["products"]
    assert [p["product_id"] for p in critical] == ["P108"]
    assert client.get("/api/risks?level=High").json()["products"] == []


@pytest.mark.parametrize("query, status", [
    ("product=P999", 404), ("product=banana", 422), ("product=P108'--", 422), ("level=Severe", 422)])
def test_bad_filters(client, query, status):
    assert client.get(f"/api/risks?{query}").status_code == status


def test_data_issues_are_grouped(client):
    issues = {i["code"]: i for i in client.get("/api/data-issues").json()["issues"]}
    assert issues["document_superseded"]["records"] == [{"record": "DOC-013", "detail": "Old transfer policy"}]
    assert all(i["count"] == len(i["records"]) and i["action"] for i in issues.values())


def test_missing_database_says_what_to_do(client, monkeypatch, tmp_path):
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "none.db"))
    for path in ("/api/health", "/api/risks", "/api/data-issues"):
        response = client.get(path)
        assert response.status_code == 503
        assert "make data" in response.json()["detail"]
    assert not (tmp_path / "none.db").exists()


def test_empty_database_is_not_ready(client, monkeypatch, tmp_path):
    (tmp_path / "empty.db").touch()
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "empty.db"))
    assert client.get("/api/risks").status_code == 503


def test_requests_at_the_same_time(client):
    """The page asks for risks and data issues together, so requests can switch threads."""
    paths = ["/api/risks", "/api/data-issues"] * 20
    with client, ThreadPoolExecutor(8) as pool:
        assert {r.status_code for r in pool.map(client.get, paths)} == {200}
