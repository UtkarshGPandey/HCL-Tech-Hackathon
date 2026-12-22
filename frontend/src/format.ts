const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const units = (value: number) => whole.format(value);

/** "2026-10-04" becomes "4 Oct", or "4 October 2026" when long. */
export function day(iso: string, style: "short" | "long" = "short"): string {
  const [year, month, date] = iso.split("-").map(Number);
  const name = MONTHS[month! - 1]!;
  return style === "short" ? `${date} ${name.slice(0, 3)}` : `${date} ${name} ${year}`;
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const percent = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;

export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The last day that stock fully covers. */
export function describeEnd(
  row: { stock: number; days_of_stock: number | null; lasts_through: string | null },
  forecastDays: number,
): string {
  if (row.stock === 0) return "Out now";
  if (row.days_of_stock === null) return `Over ${forecastDays} days`;
  return row.lasts_through ? day(row.lasts_through) : "Under 1 day";
}
