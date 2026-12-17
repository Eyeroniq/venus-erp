import type React from "react"
import { Link } from "react-router-dom"
import { AlertCircle, RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

// ------------------------------------------------------------------ page frame
export function Page({ children, narrow }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <div className={cn("mx-auto w-full flex-1 space-y-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8", narrow ? "max-w-4xl" : "max-w-[1400px]")}>
      {children}
    </div>
  )
}

export function PageHeader({
  title,
  description,
  status,
  actions,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  status?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{title}</h1>
          {status}
        </div>
        {description && <p className="max-w-[70ch] text-md text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Titled region. No card around it: tables and lists sit on the page. */
export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn("min-w-0 space-y-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-base text-ink-3">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

// ------------------------------------------------------------------ figures
/** A strip of real figures separated by hairlines. Replaces coloured stat tiles. */
export function Metrics({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule lg:grid-cols-4", className)}>{children}</dl>
  )
}

export function Metric({
  label,
  value,
  context,
  tone,
  loading,
  to,
}: {
  label: string
  value: React.ReactNode
  context?: React.ReactNode
  tone?: "danger" | "warning" | "success"
  loading?: boolean
  to?: string
}) {
  const body = (
    <>
      <dt className="text-sm text-ink-3">{label}</dt>
      <dd className="mt-1.5 text-2xl font-semibold tnum">{loading ? <Skeleton className="h-7 w-20" /> : value}</dd>
      {context != null && (
        <dd
          className={cn(
            "mt-1 flex items-center gap-1.5 text-sm",
            tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-ink-3",
          )}
        >
          {tone && !loading && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />}
          {loading ? <Skeleton className="h-4 w-32" /> : context}
        </dd>
      )}
    </>
  )
  const cls = "block min-w-0 bg-background px-5 py-4"
  return to ? (
    <Link to={to} className={cn(cls, "transition-colors duration-micro hover:bg-paper-2")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** Label / value pairs for record headers. */
export function Facts({ items }: { items: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "danger" }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-y border-rule py-4 md:grid-cols-4">
      {items.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="text-sm text-ink-3">{f.label}</dt>
          <dd className="mt-1 text-md font-medium tnum">{f.value}</dd>
          {f.hint && <dd className={cn("text-sm", f.tone === "danger" ? "text-danger" : "text-ink-3")}>{f.hint}</dd>}
        </div>
      ))}
    </dl>
  )
}

// ------------------------------------------------------------------ status
const TONES = {
  neutral: "bg-paper-3 text-ink-2",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  signal: "bg-signal-soft text-signal",
}
export type Tone = keyof typeof TONES

/** Status label: a dot plus words, so colour is never the only signal. */
export function Pill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-medium", TONES[tone], className)}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  )
}

export const severityTone = (s: string): Tone => (({ Critical: "danger", High: "warning", Medium: "info", Low: "neutral" }) as Record<string, Tone>)[s] ?? "neutral"
export const issueStatusTone = (s: string): Tone => (({ Open: "danger", "In Progress": "info", Resolved: "success" }) as Record<string, Tone>)[s] ?? "neutral"
export const stockTone = (s: string): Tone => (({ "In Stock": "success", "Low Stock": "warning", "Out of Stock": "danger" }) as Record<string, Tone>)[s] ?? "neutral"

export function TaskStatusPill({ status, qa, overdue }: { status: boolean; qa: boolean; overdue?: boolean }) {
  if (status && qa) return <Pill tone="success">QA passed</Pill>
  if (status) return <Pill tone="signal">Awaiting QA</Pill>
  if (overdue) return <Pill tone="danger">Overdue</Pill>
  return <Pill tone="info">In progress</Pill>
}

export function ProgressBar({ value, tone = "ink", className }: { value: number; tone?: "ink" | "success" | "danger"; className?: string }) {
  const v = Math.min(100, Math.max(0, value))
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-paper-3", className)}
    >
      <div
        className={cn("h-full origin-left rounded-full transition-transform duration-short ease-out", tone === "success" ? "bg-success" : tone === "danger" ? "bg-danger" : "bg-ink-2")}
        style={{ transform: `scaleX(${v / 100})` }}
      />
    </div>
  )
}

export function Progress({ done, total, percent }: { done: number; total: number; percent?: number }) {
  const p = percent ?? (total ? (done * 100) / total : 0)
  return (
    <div className="flex items-center gap-2.5">
      <ProgressBar value={p} tone={p >= 100 ? "success" : "ink"} />
      <span className="whitespace-nowrap text-sm text-ink-3 tnum">
        {done}/{total}
      </span>
    </div>
  )
}

// ------------------------------------------------------------------ data states
export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-5" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: Error | null; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-start gap-3 rounded-lg bg-danger-soft px-4 py-3 text-danger">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium">This data could not be loaded.</p>
        <p className="text-sm opacity-90">{error?.message ?? "The server did not respond."} Check that the API is running, then try again.</p>
      </div>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCw /> Retry
        </Button>
      )}
    </div>
  )
}

/** Empty state: what is empty, why it matters, one action. */
export function Empty({ title, description, action, compact }: { title: string; description?: string; action?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={cn("flex flex-col items-start gap-1 rounded-lg bg-paper-2 px-5", compact ? "py-4" : "py-8")}>
      <p className="text-base font-medium">{title}</p>
      {description && <p className="max-w-[60ch] text-base text-ink-3">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export const Nil = ({ children = "None" }: { children?: React.ReactNode }) => <span className="text-ink-3">{children}</span>

// ------------------------------------------------------------------ forms
export function Field({
  label,
  htmlFor,
  children,
  hint,
  required,
}: {
  label: string
  htmlFor?: string
  children: React.ReactNode
  hint?: string
  required?: boolean
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-2">
        {label}
        {required && <span className="text-ink-3"> (required)</span>}
      </label>
      {children}
      {hint && <p className="text-sm text-ink-3">{hint}</p>}
    </div>
  )
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-4 border-t border-rule py-6 first:border-t-0 first:pt-0 md:grid-cols-[220px_1fr]">
      <div>
        <h2 className="text-md font-semibold">{title}</h2>
        {description && <p className="mt-1 text-base text-ink-3">{description}</p>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </div>
  )
}
