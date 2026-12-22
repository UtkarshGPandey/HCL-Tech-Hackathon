import { useState } from "react";
import type { Level, PriorityOrder, ProductRisk, Risks, WarehouseRisk } from "./api";
import { addDays, day, units } from "./format";

const LEVEL_STYLE: Record<Level, string> = {
  Critical: "font-semibold text-red",
  High: "font-semibold text-amber",
  Watch: "text-slate",
  OK: "text-slate",
};

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five"];

export function RiskOverview({ risks }: { risks: Risks }) {
  const [showAll, setShowAll] = useState(false);
  const { products, priority_order: order } = risks;
  const top = products[0];

  if (!top) {
    return (
      <>
        <h1 className="text-2xl font-medium">No products to show</h1>
        <p className="mt-2 text-slate">The results are empty. Run `make data`, then reload this page.</p>
      </>
    );
  }

  const priority = products.find((p) => p.product_id === order?.product_id);
  const urgent = products.filter(
    (p) => p === priority || p.warehouses.some((w) => w.level === "Critical"),
  );
  const shown = showAll ? products : urgent;
  const from = day(addDays(risks.as_of, 1));
  const to = day(addDays(risks.as_of, risks.shortage_days));

  return (
    <section>
      <h1 className="text-[1.75rem] leading-9 font-medium">{describeTop(top, risks.shortage_days)}</h1>
      {priority && order && (
        <p className="text-[1.75rem] leading-9 font-medium">{describePriority(priority, order, risks)}</p>
      )}

      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <p className="text-slate">
          Shortages over the next {risks.shortage_days} days, {from} to {to}, if nothing new arrives
        </p>
        <fieldset className="flex gap-5">
          <legend className="sr-only">Products to show</legend>
          <Choice label="Critical and priority" checked={!showAll} onChange={() => setShowAll(false)} />
          <Choice label={`All ${products.length} products`} checked={showAll} onChange={() => setShowAll(true)} />
        </fieldset>
      </div>

      <div className="mt-2 overflow-x-auto bg-paper px-5 pb-2">
        <table className="w-full min-w-[46rem] border-collapse">
          <caption className="sr-only">Shortage risk by product and warehouse, largest shortage first</caption>
          <colgroup>
            <col className="w-[21%]" />
            <col className="w-[14%]" />
            <col className="w-[13%]" />
            <col className="w-[15%]" />
            <col className="w-[12%]" />
            <col className="w-[14%]" />
            <col className="w-[11%]" />
          </colgroup>
          <thead className="text-slate">
            <tr>
              <td colSpan={2} />
              <th scope="colgroup" className="px-3 pt-3 text-right font-normal">
                Stock record
                <div className="rule-sure mt-1" />
              </th>
              <th scope="colgroup" colSpan={4} className="py-0 pt-3 pl-3 text-left font-normal">
                Estimate
                <div className="rule-estimate mt-1" />
              </th>
            </tr>
            <tr className="text-left">
              <Head>Product</Head>
              <Head>Warehouse</Head>
              <Head right>Stock today</Head>
              <Head right>Expected orders</Head>
              <Head right>Short by</Head>
              <Head right>Lasts through</Head>
              <Head>Level</Head>
            </tr>
          </thead>
          {shown.map((product) => (
            <ProductRows
              key={product.product_id}
              product={product}
              order={product === priority ? order : null}
              forecastDays={risks.forecast_days}
            />
          ))}
        </table>
      </div>

      <div className="mt-3 text-slate">
        <p>Expected orders: {lowerFirst(risks.method)}.</p>
        <p>Critical means under 2 days of stock, High under 7, Watch under 14.</p>
      </div>
    </section>
  );
}

function ProductRows({
  product,
  order,
  forecastDays,
}: {
  product: ProductRisk;
  order: PriorityOrder | null;
  forecastDays: number;
}) {
  return (
    <tbody className="border-t-2 border-ink">
      {product.warehouses.map((row, index) => (
        <tr key={row.warehouse_id} className={index ? "border-t border-line" : ""}>
          {index === 0 && (
            <th scope="rowgroup" rowSpan={product.warehouses.length} className="py-1 pr-3 text-left align-top">
              <span className="text-2xl font-semibold">{product.product_id}</span>
              <span className="block font-normal">
                {product.short_units > 0 ? `${units(product.short_units)} short` : "No shortage this week"}
              </span>
              {order && (
                <span className="block font-normal text-slate">Priority order, {order.source}</span>
              )}
            </th>
          )}
          <td className="py-1 pr-3">{row.warehouse_id}</td>
          <Number>{units(row.stock)}</Number>
          <Number>{units(row.expected_orders)}</Number>
          <Number strong={row.short_units > 0}>{row.short_units > 0 ? units(row.short_units) : "None"}</Number>
          <Number>{describeEnd(row, forecastDays)}</Number>
          <td className={`px-3 py-1 ${LEVEL_STYLE[row.level]}`}>{row.level}</td>
        </tr>
      ))}
    </tbody>
  );
}

function Head({ children, right }: { children: string; right?: boolean }) {
  return (
    <th scope="col" className={`py-2 font-medium ${right ? "px-3 text-right" : "pr-3 last:pl-3"}`}>
      {children}
    </th>
  );
}

function Number({ children, strong }: { children: string; strong?: boolean }) {
  return <td className={`px-3 py-1 text-right ${strong ? "font-semibold" : ""}`}>{children}</td>;
}

function Choice({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="radio" name="products" checked={checked} onChange={onChange} className="size-4 accent-petrol" />
      {label}
    </label>
  );
}

function describeTop(top: ProductRisk, days: number): string {
  const count = top.warehouses.length;
  const every = count === 2 ? "both" : `all ${COUNT_WORDS[count] ?? count}`;
  if (top.short_units <= 0) return `No product is expected to run short in the next ${days} days.`;
  if (top.stock === 0 && count > 1) {
    return `${top.product_id} is out of stock in ${every} warehouses.`;
  }
  return `${top.product_id} could be about ${units(top.short_units)} units short in the next ${days} days.`;
}

function describePriority(product: ProductRisk, order: PriorityOrder, risks: Risks): string {
  const due = `a priority order is due by ${day(order.due_by)}${order.due_by_is_assumed ? " (our assumption)" : ""}`;
  return product.short_units > 0
    ? `${product.product_id} could be about ${units(product.short_units)} units short, and ${due}.`
    : `${product.product_id} can cover the next ${risks.shortage_days} days, but ${due}.`;
}

function describeEnd(row: WarehouseRisk, forecastDays: number): string {
  if (row.stock === 0) return "Out now";
  if (row.days_of_stock === null) return `Over ${forecastDays} days`;
  return row.lasts_through ? day(row.lasts_through) : "Under 1 day";
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
