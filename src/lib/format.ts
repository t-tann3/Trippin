import type { Category } from "@/server/types";

const PALETTE = ["#24312e", "#9a3b24", "#1f4d45", "#2c5578", "#6e4b2a", "#6b3a4e", "#3d5c34", "#8a4b2f"];

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function parseDollars(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null;
  const [dollars, cents = ""] = trimmed.split(".");
  const value = Number(dollars) * 100 + Number((cents + "00").slice(0, 2));
  if (!Number.isInteger(value) || value <= 0 || value > 100_000_000) return null;
  return value;
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function todayISO(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatRange(start: string, end: string): string {
  const startDate = parseISODate(start);
  const endDate = parseISODate(end);
  const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
  const sameMonth =
    startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear();
  const inner = sameMonth
    ? `${monthDay.format(startDate)} – ${endDate.getDate()}`
    : `${monthDay.format(startDate)} – ${monthDay.format(endDate)}`;
  return `${inner}, ${startDate.getFullYear()}`;
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(parseISODate(iso));
}

export function tripStatus(start: string, end: string, today = todayISO()): string {
  if (end < today) return "Wrapped";
  if (start > today) return "Upcoming";
  return "On the road";
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function memberColor(index: number): string {
  return PALETTE[index % PALETTE.length];
}

export function categoryLabel(category: Category): string {
  switch (category) {
    case "stay":
      return "Stay";
    case "food":
      return "Food";
    case "transit":
      return "Transit";
    case "activity":
      return "Activity";
    case "other":
      return "Other";
  }
}

export function yourBalancePhrase(cents: number): string {
  if (cents > 0) return `You're owed ${formatMoney(cents)}`;
  if (cents < 0) return `You owe ${formatMoney(Math.abs(cents))}`;
  return "You're square";
}
