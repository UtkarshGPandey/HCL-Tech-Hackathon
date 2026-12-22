import { useState } from "react";
import type { Level, PriorityOrder, ProductRisk, Risks } from "./api";
import { addDays, day, describeEnd, lowerFirst, units } from "./format";
import { Link } from "./router";
import { CertaintyRow, Headline, Num, Th } from "./ui";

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
      <Headline second={priority && order && describePriority(priority, order, risks)}>
        {describeTop(top, risks.shortage_days)}
      </Headline>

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
            <CertaintyRow labels={2} estimates={4} />
            <tr className="text-left">
              <Th>Product</Th>
              <Th>Warehouse</Th>
              <Th right>Stock today</Th>
              <Th right>Expected orders</Th>
              <Th right>Short by</Th>
              <Th right>Lasts through</Th>
              <th scope="col" className="px-3 py-2 font-medium">Level</th>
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
              <Link
                href={`/products/${product.product_id}`}
                className="text-2xl font-semibold text-petrol underline decoration-1 underline-offset-4"
              >
                {product.product_id}
              </Link>
              <span className="block font-normal">
                {product.short_units > 0 ? `${units(product.short_units)} short` : "No shortage this week"}
              </span>
              {order && (
                <span className="block font-normal text-slate">Priority order, {order.source}</span>
              )}
            </th>
          )}
          <td className="py-1 pr-3">{row.warehouse_id}</td>
          <Num>{units(row.stock)}</Num>
          <Num>{units(row.expected_orders)}</Num>
          <Num strong={row.short_units > 0}>{row.short_units > 0 ? units(row.short_units) : "None"}</Num>
          <Num>{describeEnd(row, forecastDays)}</Num>
          <td className={`px-3 py-1 ${LEVEL_STYLE[row.level]}`}>{row.level}</td>
        </tr>
      ))}
    </tbody>
  );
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
