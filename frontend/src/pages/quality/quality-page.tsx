import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { CheckCircle2, MoreHorizontal, Plus, RotateCcw, Timer, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Metric, Metrics, Nil, Page, PageHeader, Pill, issueStatusTone, severityTone } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { IssueDialog } from "@/components/erp-forms"
import { TasksTable } from "@/components/tasks-table"
import { useAuth } from "@/lib/auth"
import { fmtDate } from "@/lib/format"
import { useDeleteIssue, useQualityIssues, useQualityStats, useTasks, useUpdateIssue } from "@/lib/queries"
import type { QualityIssue } from "@/lib/types"

const SEVERITY_ORDER: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 }

function IssuesTable({ status, unresolved, onReport }: { status?: string; unresolved?: boolean; onReport?: () => void }) {
  const q = useQualityIssues(status)
  const update = useUpdateIssue()
  const del = useDeleteIssue()
  const confirm = useConfirm()
  const { can } = useAuth()
  const rows = q.data && (unresolved ? q.data.filter((i) => i.status !== "Resolved").sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) : q.data)

  const columns: Column<QualityIssue>[] = [
    {
      header: "Issue",
      cell: (i) => (
        <div className="min-w-[220px] max-w-[420px]">
          <div className="font-medium">{i.title}</div>
          <div className="text-sm text-ink-3 tnum">
            {i.issue_id} · reported {fmtDate(i.created_at)}
            {i.reporter_name && ` by ${i.reporter_name}`}
          </div>
          {i.description && (
            <div className="mt-0.5 truncate text-sm text-ink-2" title={i.description}>
              {i.description}
            </div>
          )}
        </div>
      ),
    },
    {
      header: "Drawing",
      cell: (i) =>
        i.drawing_name ? (
          <div>
            <div>{i.drawing_name}</div>
            <div className="text-sm text-ink-3 tnum">{[i.drawing_id, i.task_id].filter(Boolean).join(" · ")}</div>
          </div>
        ) : (
          <Nil>Not linked</Nil>
        ),
    },
    { header: "Severity", cell: (i) => <Pill tone={severityTone(i.severity)}>{i.severity}</Pill> },
    {
      header: "Status",
      cell: (i) => (
        <div>
          <Pill tone={issueStatusTone(i.status)}>{i.status}</Pill>
          {i.resolved_at && <div className="mt-1 text-sm text-ink-3">{fmtDate(i.resolved_at)}</div>}
        </div>
      ),
    },
    {
      header: <span className="sr-only">Actions</span>,
      className: "w-10",
      cell: (i) =>
        !can("quality.manage") && !can("quality.delete") ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${i.issue_id}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {can("quality.manage") && i.status === "Open" && (
              <DropdownMenuItem onClick={() => update.mutate({ id: i.issue_id, status: "In Progress" })}>
                <Timer /> Start working on it
              </DropdownMenuItem>
            )}
            {can("quality.manage") &&
              (i.status !== "Resolved" ? (
                <DropdownMenuItem onClick={() => update.mutate({ id: i.issue_id, status: "Resolved" })}>
                  <CheckCircle2 /> Mark resolved
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => update.mutate({ id: i.issue_id, status: "Open" })}>
                  <RotateCcw /> Reopen
                </DropdownMenuItem>
              ))}
            {can("quality.delete") && can("quality.manage") && <DropdownMenuSeparator />}
            {can("quality.delete") && (
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={async () => {
                if (await confirm({ title: `Delete ${i.issue_id}?`, description: "The issue record is removed for good.", confirmLabel: "Delete issue", destructive: true }))
                  del.mutate(i.issue_id)
              }}
            >
              <Trash2 /> Delete issue
            </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        ),
    },
  ]

  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(i) => i.issue_id}
      isLoading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      searchText={(i) => `${i.issue_id} ${i.title} ${i.description ?? ""} ${i.drawing_name ?? ""} ${i.reporter_name ?? ""}`}
      searchPlaceholder="Filter issues"
      searchParam="q"
      empty={
        unresolved
          ? {
              title: "No open quality issues",
              description: "Issues logged during production or raised by a QA rejection appear here until resolved.",
              action: onReport && (
                <Button size="sm" variant="outline" onClick={onReport}>
                  Report an issue
                </Button>
              ),
            }
          : { title: "No resolved issues yet", description: "Issues move here once they are marked resolved." }
      }
    />
  )
}

export default function QualityPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "issues"
  const { data: s, isLoading } = useQualityStats()
  const awaiting = useTasks({ awaiting_qa: true })
  const [reportOpen, setReportOpen] = useState(false)

  return (
    <Page>
      <PageHeader
        title="Quality"
        description="Inspect finished operations and track non-conformances to closure."
        actions={
          <Button onClick={() => setReportOpen(true)}>
            <Plus /> Report issue
          </Button>
        }
      />
      <Metrics>
        <Metric
          label="Open issues"
          loading={isLoading}
          value={s && s.open_issues + s.in_progress_issues}
          context={s && (s.critical_open ? `${s.critical_open} critical` : `${s.in_progress_issues} being worked on`)}
          tone={s?.critical_open ? "danger" : undefined}
        />
        <Metric
          label="Awaiting inspection"
          loading={isLoading}
          value={s?.awaiting_inspection}
          context="Finished tasks not yet inspected"
          to="/quality?tab=inspections"
        />
        <Metric
          label="Pass rate"
          loading={isLoading}
          value={s?.pass_rate != null ? `${s.pass_rate}%` : "No data"}
          context={s && `${s.qa_passed} passed, ${s.qa_rejected} rejected`}
        />
        <Metric
          label="Time to resolve"
          loading={isLoading}
          value={s?.avg_resolution_days != null ? `${s.avg_resolution_days} days` : "No data"}
          context={s && `Average over ${s.resolved_issues} resolved issues`}
        />
      </Metrics>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="issues">Open issues</TabsTrigger>
          <TabsTrigger value="inspections">
            Inspection queue
            {!!s?.awaiting_inspection && <span className="rounded-full bg-signal-soft px-1.5 text-sm text-signal tnum">{s.awaiting_inspection}</span>}
          </TabsTrigger>
          <TabsTrigger value="resolved">Resolved</TabsTrigger>
        </TabsList>
        <TabsContent value="issues">
          <IssuesTable unresolved onReport={() => setReportOpen(true)} />
        </TabsContent>
        <TabsContent value="inspections" className="space-y-3">
          <p className="text-base text-ink-3">
            {can("tasks.inspect")
              ? "Passing approves the operation. Rejecting logs an issue and sends the task back to the worker."
              : "Finished operations waiting for a QA inspector. Only the QA group can pass or reject them."}
          </p>
          <TasksTable
            tasks={awaiting.data}
            isLoading={awaiting.isLoading}
            error={awaiting.error}
            onRetry={() => awaiting.refetch()}
            mode="qa"
            empty={{ title: "Nothing waiting for inspection", description: "Tasks show up here as soon as a worker marks them done." }}
          />
        </TabsContent>
        <TabsContent value="resolved">
          <IssuesTable status="Resolved" />
        </TabsContent>
      </Tabs>
      <IssueDialog open={reportOpen} onOpenChange={setReportOpen} />
    </Page>
  )
}
