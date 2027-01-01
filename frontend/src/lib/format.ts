const taka = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const dayAndTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka",
});
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Dhaka" });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });

export const formatTaka = (amount: number) => `৳${taka.format(amount)}`;

/** A stopwatch: "0:07.0", "2:11.2". */
export function formatStopwatch(seconds: number): string {
  const tenths = Math.max(0, Math.round(seconds * 10));
  return `${Math.floor(tenths / 600)}:${String(Math.floor((tenths % 600) / 10)).padStart(2, "0")}.${tenths % 10}`;
}

/** One case costs less than a cent, so small amounts need more digits. */
export const formatUsd = (amount: number) => `$${amount.toFixed(amount < 1 ? 4 : 2)}`;

/** Our own failures can have no city time. */
export const formatTime = (value: string | null) => (value ? safely(dayAndTime, value) : "");
export const formatClock = (value: string) => safely(clock, value);
export const formatDay = (value: string) => safely(day, value);

function safely(format: Intl.DateTimeFormat, value: string): string {
  // The city runs on +06:00. A time without a zone is city time.
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(value.includes("T") && !hasZone ? `${value}+06:00` : value);
  return Number.isNaN(date.getTime()) ? value : format.format(date);
}
