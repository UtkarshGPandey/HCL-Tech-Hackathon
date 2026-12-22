import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { forgetAnswers } from "./api";
import { App } from "./App";
import { addDays, day } from "./format";

const row = (warehouse_id: string, stock: number, short_units: number, level: string, lasts: string | null) => ({
  warehouse_id, stock, short_units, level, lasts_through: lasts,
  expected_orders: 70, expected_low: 60, expected_high: 80,
  short_low: Math.max(0, 60 - stock), short_high: Math.max(0, 80 - stock),
  days_of_stock: level === "OK" ? null : stock / 10,
});
const P108 = [row("WH-WEST", 0, 70, "Critical", null), row("WH-NORTH", 0, 70, "Critical", null)];
const P101 = [row("WH-WEST", 94, 0, "Watch", "2026-10-07"), row("WH-NORTH", 500, 0, "OK", null)];

const RISKS = {
  as_of: "2026-09-28", method: "Recent orders and day of the week", shortage_days: 7, forecast_days: 14,
  priority_order: { product_id: "P101", source: "DOC-012", due_by: "2026-10-04", due_by_is_assumed: true },
  products: [
    { product_id: "P108", stock: 0, short_units: 140, warehouses: P108 },
    { product_id: "P104", stock: 30, short_units: 40, warehouses: [row("WH-WEST", 30, 40, "High", "2026-10-01")] },
    { product_id: "P101", stock: 594, short_units: 0, warehouses: P101 },
  ],
};
const days = (from: string, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i));
const history = days("2026-08-18", 42).map((date, i) => ({ date, orders: i === 40 ? null : 10 }));
const outlook = days("2026-09-29", 14).map((date) => ({ date, units: 10, low: 8, high: 14 }));
const forecast = (id: string, rows: object[], jump: number | null, growsUntil = "2026-10-04") => ({
  ...RISKS, product_id: id, jump_ratio: jump,
  case_meanings: jump ? { Fades: "Back to normal", Holds: "Stays", Grows: "Another 40%" } : {},
  warehouses: rows.map((r) => ({ ...r, history, forecast: outlook, cases: jump ? [
    { name: "Fades", expected_orders: 56, short_units: 0, days_of_stock: null, lasts_through: null, level: "OK" },
    { name: "Holds", expected_orders: 70, short_units: 0, days_of_stock: 9, lasts_through: "2026-10-07", level: "Watch" },
    { name: "Grows", expected_orders: 98, short_units: 18, days_of_stock: 6.7, lasts_through: growsUntil, level: "High" },
  ] : [] })),
});
const score = (name: string, error: number) => ({ name, error, bias: 0, chosen: name === "Ours", weeks: [error] });
const ANSWERS: Record<string, unknown> = {
  "/api/risks": RISKS,
  "/api/forecasts/P108": forecast("P108", P108, null),
  "/api/forecasts/P101": forecast("P101", P101, 1.71),
  "/api/evaluation": {
    weeks: ["2026-08-18", "2026-09-22"], range_share: 0.8, range: { inside: 140, checked: 180 },
    methods: [score("Ours", 0.116), score("Poisson regression (ML)", 0.121)],
    jumped: [{ product_id: "P101", ratio: 1.71, range: { inside: 0, checked: 3 }, methods: [
      { name: "Poisson regression (ML)", error: 0.214, bias: 0, last_week_error: 0.335 },
      { name: "Ours", error: 0.225, bias: 0, last_week_error: 0.382 }] }],
  },
  "/api/data-issues": { issues: [{ code: "missing_orders", title: "Customer orders missing", action: "Kept as missing.",
    count: 1, records: [{ record: "P101 WH-SOUTH, 26 Sep", detail: "40 units were sold that day" }] }] },
};

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const serve = (changes: Record<string, unknown> = {}) => {
  const fake = vi.fn(async (path: string) => reply({ ...ANSWERS, ...changes }[path]));
  vi.stubGlobal("fetch", fake);
  return fake;
};
const open = (path: string) => { window.history.replaceState(null, "", path); render(<App />); };
const heading = async (text: RegExp | string) => screen.findByRole("heading", { level: 1, name: text });

beforeEach(() => { forgetAnswers(); vi.stubGlobal("scrollTo", vi.fn()); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("overview: loading, then the biggest shortage and the priority order", async () => {
  serve();
  open("/");
  expect(screen.getByRole("status").textContent).toContain("Loading");
  await heading("P108 is out of stock in both warehouses.");
  screen.getByText("P101 can cover the next 7 days, but a priority order is due by 4 Oct (our assumption).");
  screen.getByText("Stock as of 28 September 2026");
});

test("overview: critical and priority products first, all on request", async () => {
  serve();
  open("/");
  const table = await screen.findByRole("table");
  const names = () => within(table).getAllByText(/^P\d{3}$/).map((n) => n.textContent);
  expect(names()).toEqual(["P108", "P101"]);
  fireEvent.click(screen.getByLabelText("All 3 products"));
  expect(names()).toEqual(["P108", "P104", "P101"]);
  expect(within(table).getAllByText("Out now")).toHaveLength(2);
  within(table).getByText("Over 14 days");
});

test("the demo path runs without dead ends, and Back works", async () => {
  const fetched = serve();
  open("/");
  fireEvent.click(await screen.findByRole("link", { name: "P108" }));
  await heading("P108 could be about 140 units short in the next 7 days.");
  expect(document.title).toBe("P108 | Supply risk");
  fireEvent.click(screen.getByRole("link", { name: "Compare with P101" }));
  await heading("P101 orders jumped about 70% in the last week.");
  fireEvent.click(screen.getByRole("link", { name: "See how accurate this forecast is" }));
  await heading("On past weeks, our forecast was off by about 12%.");
  expect(window.location.pathname).toBe("/evidence");
  fireEvent.click(screen.getByRole("link", { name: "Risk overview" }));
  await heading("P108 is out of stock in both warehouses.");
  expect(fetched.mock.calls.filter(([path]) => path === "/api/risks")).toHaveLength(1);
});

test("product: shows ranges when orders are steady", async () => {
  serve();
  open("/products/P108");
  await heading(/P108/);
  expect(screen.getAllByText("60 to 80").length).toBeGreaterThan(0);
  expect(screen.queryByText("Fades")).toBeNull();
});

test("product: shows three cases after a jump, and says what they leave out", async () => {
  serve();
  open("/products/P101");
  await heading(/P101 orders jumped/);
  screen.getByText("Every warehouse lasts to the assumed deadline of 4 Oct in all three cases, before counting the priority order.");
  screen.getByText(/priority order is not included, because its size is not given/);
  expect(screen.getAllByText("18 short this week")).toHaveLength(2);
});

test("product: warns when a case fails before the deadline", async () => {
  serve({ "/api/forecasts/P101": forecast("P101", P101, 1.71, "2026-10-02") });
  open("/products/P101");
  await screen.findByText(/would run out before the assumed deadline of 4 Oct if it grows, before counting the priority order/);
});

test("chart can be read with the keyboard, including gaps", async () => {
  serve();
  open("/products/P108");
  const chart = (await screen.findAllByRole("img"))[0]!;
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  screen.getByText("27 Sep: record missing");
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  screen.getByText("28 Sep: 10 orders");
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  screen.getByText("29 Sep: about 10, likely 8 to 14");
});

test("evidence: reports weak spots as well as strengths, and data problems", async () => {
  serve();
  open("/evidence");
  await heading(/off by about 12%/);
  screen.getByText(/lowest error of the 2 methods, but only just/);
  screen.getByText(/It held 78% \(140 of 180\)/);
  screen.getByText(/our error was 38%, and none of its 3 warehouses landed in the likely range/);
  screen.getByText("P101 WH-SOUTH, 26 Sep");
});

test("explains a failure and recovers on retry", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => reply({ detail: "No results yet. Run `make data`, then reload." }, 503)));
  open("/");
  expect((await screen.findByRole("alert")).textContent).toContain("make data");
  serve();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("table");
});

test("handles no server, no results and wrong addresses", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
  open("/");
  expect((await screen.findByRole("alert")).textContent).toContain("not responding");
  cleanup();
  serve({ "/api/risks": { ...RISKS, products: [] } });
  open("/");
  await heading("No products to show");
  cleanup();
  forgetAnswers();
  serve();
  open("/products/P999");
  await heading("There is no product called P999");
  cleanup();
  open("/nowhere");
  await heading("There is no page at this address");
});

test("dates do not shift", () => {
  expect(day("2026-09-28", "long")).toBe("28 September 2026");
  expect(day(addDays("2026-09-28", 7))).toBe("5 Oct");
});
