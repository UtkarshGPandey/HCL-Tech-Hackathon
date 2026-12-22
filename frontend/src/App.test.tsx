import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Risks } from "./api";
import { App } from "./App";
import { addDays, day } from "./format";

const row = (warehouse_id: string, stock: number, short_units: number, level: string, lasts: string | null) => ({
  warehouse_id, stock, expected_orders: 70, short_units, level,
  days_of_stock: level === "OK" ? null : stock / 10, lasts_through: lasts,
});

const RISKS = {
  as_of: "2026-09-28", method: "Average of the last 7 days", shortage_days: 7, forecast_days: 14,
  priority_order: { product_id: "P101", source: "DOC-012", due_by: "2026-10-04", due_by_is_assumed: true },
  products: [
    { product_id: "P108", stock: 0, short_units: 140, warehouses: [
      row("WH-WEST", 0, 70, "Critical", null), row("WH-NORTH", 0, 70, "Critical", null)] },
    { product_id: "P104", stock: 30, short_units: 40, warehouses: [row("WH-WEST", 30, 40, "High", "2026-10-01")] },
    { product_id: "P101", stock: 594, short_units: 0, warehouses: [
      row("WH-WEST", 94, 0, "Watch", "2026-10-07"), row("WH-NORTH", 500, 0, "OK", null)] },
  ],
} as Risks;
const ISSUES = { issues: [{ code: "missing_orders", title: "Customer orders missing", action: "Kept as missing.",
  count: 1, records: [{ record: "P101 WH-SOUTH, 26 Sep", detail: "40 units were sold that day" }] }] };

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const serve = (risks: unknown = RISKS, status = 200) =>
  vi.stubGlobal("fetch", vi.fn(async (path: string) => reply(path.includes("risks") ? risks : ISSUES, status)));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("shows loading, then the biggest shortage and the priority order", async () => {
  serve();
  render(<App />);
  expect(screen.getByRole("status").textContent).toContain("Loading");
  expect((await screen.findByRole("heading", { level: 1 })).textContent)
    .toBe("P108 is out of stock in both warehouses.");
  screen.getByText("P101 can cover the next 7 days, but a priority order is due by 4 Oct (our assumption).");
  screen.getByText("Stock as of 28 September 2026");
});

test("lists critical and priority products first, and all on request", async () => {
  serve();
  render(<App />);
  const table = await screen.findByRole("table");
  const names = () => within(table).getAllByText(/^P\d{3}$/).map((n) => n.textContent);
  expect(names()).toEqual(["P108", "P101"]);
  fireEvent.click(screen.getByLabelText("All 3 products"));
  expect(names()).toEqual(["P108", "P104", "P101"]);
  expect(within(table).getAllByText("Out now")).toHaveLength(2);
  within(table).getByText("Over 14 days");
});

test("shows data problems with their records", async () => {
  serve();
  render(<App />);
  await screen.findByText("Customer orders missing");
  screen.getByText("P101 WH-SOUTH, 26 Sep");
});

test("explains a failure and recovers on retry", async () => {
  serve({ detail: "No results yet. Run `make data`, then reload." }, 503);
  render(<App />);
  expect((await screen.findByRole("alert")).textContent).toContain("make data");
  serve();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("table");
});

test("says so when the server is unreachable or results are empty", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
  render(<App />);
  expect((await screen.findByRole("alert")).textContent).toContain("not responding");
  cleanup();
  serve({ ...RISKS, products: [] });
  render(<App />);
  await screen.findByText("No products to show");
});

test("dates do not shift", () => {
  expect(day("2026-09-28", "long")).toBe("28 September 2026");
  expect(day(addDays("2026-09-28", 7))).toBe("5 Oct");
});
