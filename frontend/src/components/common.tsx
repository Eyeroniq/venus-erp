import type React from "react"
import { AlertTriangle, CheckCircle, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export function Page({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 space-y-6 p-6 md:p-8 pt-6">{children}</div>
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="page-header flex flex-wrap items-center justify-between gap-4 !mb-0">
      <div>
        <h2 className="page-header-title">{title}</h2>
        {description && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

const GRADIENTS = {
  blue: ["gradient-card-blue", "text-blue-100"],
  purple: ["gradient-card-purple", "text-purple-100"],
  green: ["gradient-card-green", "text-green-100"],
  amber: ["gradient-card-amber", "text-amber-100"],
  red: ["gradient-card-red", "text-red-100"],
} as const

export function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  color,
  loading,
}: {
  title: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon: React.ElementType
  color: keyof typeof GRADIENTS
  loading?: boolean
}) {
  const [card, muted] = GRADIENTS[color]
  return (
    <Card className={cn("dashboard-card", card)}>
      <CardHeader className="pb-2 space-y-0 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className={cn("h-4 w-4", muted)} />
      </CardHeader>
      <CardContent>
        {loading ? <Skeleton className="h-8 w-24 bg-white/30" /> : <div className="text-2xl font-bold">{value}</div>}
        {hint != null && <p className={cn("text-xs mt-1", muted)}>{loading ? " " : hint}</p>}
      </CardContent>
    </Card>
  )
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">{children}</div>
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={cn("dashboard-card", className)}>
      <CardHeader className="dashboard-card-header flex flex-row items-center justify-between space-y-0 gap-4">
        <div>
          <CardTitle className="text-gray-800 dark:text-white">{title}</CardTitle>
          {description && <CardDescription className="text-gray-500 dark:text-gray-400 mt-1">{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent className="dashboard-card-content">{children}</CardContent>
    </Card>
  )
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  )
}

export function ErrorState({ error }: { error: Error | null }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      <AlertTriangle className="h-4 w-4" /> {error?.message ?? "Failed to load"}
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[160px] items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50 text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800/40 dark:text-gray-400">
      {children}
    </div>
  )
}

export function ProgressBar({ value, color = "blue" }: { value: number; color?: "blue" | "green" | "amber" | "red" }) {
  return (
    <div className="w-[100px] progress-bar-enhanced">
      <div className={`progress-value-${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

const TONE = {
  green: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  red: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  gray: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200",
  purple: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
}
export type Tone = keyof typeof TONE

export function Pill({ tone, children, icon }: { tone: Tone; children: React.ReactNode; icon?: "check" | "alert" }) {
  return (
    <Badge className={cn("border-transparent font-medium shadow-none hover:opacity-90 whitespace-nowrap", TONE[tone], `hover:${TONE[tone].split(" ")[0]}`)}>
      {icon === "check" && <CheckCircle className="mr-1 h-3 w-3" />}
      {icon === "alert" && <AlertTriangle className="mr-1 h-3 w-3" />}
      {children}
    </Badge>
  )
}

export const severityTone = (s: string): Tone => ({ Critical: "red", High: "amber", Medium: "blue", Low: "green" })[s] as Tone ?? "gray"
export const issueStatusTone = (s: string): Tone => ({ Open: "red", "In Progress": "blue", Resolved: "green" })[s] as Tone ?? "gray"
export const stockTone = (s: string): Tone => ({ "In Stock": "green", "Low Stock": "amber", "Out of Stock": "red" })[s] as Tone ?? "gray"

export function TaskStatusPill({ status, qa, overdue }: { status: boolean; qa: boolean; overdue?: boolean }) {
  if (status && qa) return <Pill tone="green" icon="check">QA Passed</Pill>
  if (status) return <Pill tone="purple">Awaiting QA</Pill>
  if (overdue) return <Pill tone="red" icon="alert">Overdue</Pill>
  return <Pill tone="blue">In Progress</Pill>
}

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-sm font-medium leading-none text-gray-700 dark:text-gray-200">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
