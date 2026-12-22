export type Level = "Critical" | "High" | "Watch" | "OK";

export interface WarehouseRisk {
  warehouse_id: string;
  stock: number;
  expected_orders: number;
  short_units: number;
  days_of_stock: number | null;
  lasts_through: string | null;
  level: Level;
}

export interface ProductRisk {
  product_id: string;
  short_units: number;
  stock: number;
  warehouses: WarehouseRisk[];
}

export interface PriorityOrder {
  product_id: string;
  source: string;
  due_by: string;
  due_by_is_assumed: boolean;
}

export interface Risks {
  as_of: string;
  method: string;
  shortage_days: number;
  forecast_days: number;
  priority_order: PriorityOrder | null;
  products: ProductRisk[];
}

export interface DataIssue {
  code: string;
  title: string;
  action: string;
  count: number;
  records: { record: string; detail: string }[];
}

async function get<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path);
  } catch {
    throw new Error("The server is not responding. Check that it is running.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      typeof body?.detail === "string"
        ? body.detail
        : `The server returned an error (${response.status}). Check that it is running.`,
    );
  }
  return response.json();
}

export async function loadOverview(): Promise<{ risks: Risks; issues: DataIssue[] }> {
  const [risks, data] = await Promise.all([
    get<Risks>("/api/risks"),
    get<{ issues: DataIssue[] }>("/api/data-issues"),
  ]);
  return { risks, issues: data.issues };
}
