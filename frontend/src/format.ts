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
