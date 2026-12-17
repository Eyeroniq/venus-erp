import { differenceInCalendarDays, format, parseISO } from "date-fns"

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: import.meta.env.VITE_CURRENCY ?? "INR",
  maximumFractionDigits: 2,
})
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 })
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 })

export const fmtMoney = (n: number | null | undefined) => (n == null ? "Not set" : currency.format(n))
export const fmtCompact = (n: number) => compact.format(n)
export const fmtNumber = (n: number) => number.format(n)

export const toDate = (s: string) => parseISO(s)
export const fmtDate = (s: string | null | undefined) => (s ? format(parseISO(s), "d MMM yyyy") : "Not set")
export const fmtDateTime = (s: string | null | undefined) => (s ? format(parseISO(s), "d MMM yyyy, HH:mm") : "Never")
export const isoDate = (d: Date) => format(d, "yyyy-MM-dd")

export function daysUntil(s: string): number {
  return differenceInCalendarDays(parseISO(s), new Date())
}

export function dueLabel(s: string): string {
  const d = daysUntil(s)
  if (d < -1) return `${-d} days overdue`
  if (d === -1) return "1 day overdue"
  if (d === 0) return "Due today"
  if (d === 1) return "Due tomorrow"
  return `Due in ${d} days`
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join("")

export const CATEGORY_LABELS: Record<string, string> = {
  raw: "Raw Material",
  wip: "Work In Progress",
  finished: "Finished Good",
  tool: "Tool/Equipment",
  packaging: "Packaging Material",
}
