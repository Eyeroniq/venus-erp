import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { AlertTriangle, CheckCircle, ClipboardCheck, FileCheck, MoreHorizontal, Plus, RotateCcw, Timer, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Page, PageHeader, Pill, SectionCard, StatCard, StatGrid, issueStatusTone, severityTone } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { IssueDialog } from "@/components/erp-forms"
import { TasksTable } from "@/components/tasks-table"
import { fmtDate } from "@/lib/format"
import { useDeleteIssue, useQualityIssues, useQualityStats, useTasks, useUpdateIssue } from "@/lib/queries"
import type { QualityIssue } from "@/lib/types"

function IssuesTable({ status, unresolved }: { status?: string; unresolved?: boolean }) {
  const { data: all, isLoading, error } = useQualityIssues(status)
  const data = unresolved ? all?.filter((q) => q.status !== "Resolved") : all
  const update = useUpdateIssue()
  const del = useDeleteIssue()
  const confirm = useConfirm()

  const columns: Column<QualityIssue>[] = [
    { header: "Issue ID", cell: (q) => <span className="font-medium whitespace-nowrap text-gray-800 dark:text-white">{q.issue_id}</span> },
    {
      header: "Title",
      cell: (q) => (
        <div className="max-w-[340px]">
          <div className="font-medium text-gray-800 dark:text-white">{q.title}</div>
          {q.description && <div className="truncate text-xs text-gray-500" title={q.description}>{q.description}</div>}
          <div className="text-xs text-gray-500 dark:text-gray-400">Reported {fmtDate(q.created_at)}</div>
        </div>
      ),
    },
    {
      header: "Drawing / Task",
      cell: (q) => (
        <div className="text-sm">
          <div>{q.drawing_name ?? "—"}</div>
          <div className="text-xs text-gray-500">{[q.drawing_id, q.task_id].filter(Boolean).join(" · ")}</div>
        </div>
      ),
    },
    { header: "Reported By", cell: (q) => <span className="text-gray-700 dark:text-gray-300">{q.reporter_name ?? "—"}</span> },
    { header: "Severity", cell: (q) => <Pill tone={severityTone(q.severity)} icon={q.severity === "Critical" ? "alert" : undefined}>{q.severity}</Pill> },
    {
      header: "Status",
      cell: (q) => (
        <div>
          <Pill tone={issueStatusTone(q.status)} icon={q.status === "Resolved" ? "check" : undefined}>
            {q.status}
          </Pill>
          {q.resolved_at && <div className="mt-1 text-xs text-gray-500">{fmtDate(q.resolved_at)}</div>}
        </div>
      ),
    },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (q) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open menu</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[180px]">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            {q.status === "Open" && (
              <DropdownMenuItem onClick={() => update.mutate({ id: q.issue_id, status: "In Progress" })}>
                <Timer className="mr-2 h-4 w-4 text-blue-500" /> Start working
              </DropdownMenuItem>
            )}
            {q.status !== "Resolved" ? (
              <DropdownMenuItem onClick={() => update.mutate({ id: q.issue_id, status: "Resolved" })}>
                <CheckCircle className="mr-2 h-4 w-4 text-green-500" /> Mark as resolved
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => update.mutate({ id: q.issue_id, status: "Open" })}>
                <RotateCcw className="mr-2 h-4 w-4 text-amber-500" /> Reopen
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-600 dark:text-red-400"
              onClick={async () => {
                if (await confirm({ title: `Delete ${q.issue_id}?`, confirmLabel: "Delete issue", destructive: true })) del.mutate(q.issue_id)
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete issue
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <DataTable
      rows={data}
      columns={columns}
      rowKey={(q) => q.issue_id}
      isLoading={isLoading}
      error={error}
      searchText={(q) => `${q.issue_id} ${q.title} ${q.description ?? ""} ${q.drawing_name ?? ""} ${q.reporter_name ?? ""}`}
      searchPlaceholder="Search issues…"
      empty={unresolved ? "No open quality issues" : "No quality issues"}
    />
  )
}

export default function QualityPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "issues"
  const { data: s, isLoading } = useQualityStats()
  const awaiting = useTasks({ awaiting_qa: true })
  const [reportOpen, setReportOpen] = useState(false)

  return (
    <Page>
      <PageHeader
        title="Quality Assurance"
        actions={
          <Button className="btn-primary-gradient" onClick={() => setReportOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Report Quality Issue
          </Button>
        }
      />
      <StatGrid>
        <StatCard
          color="red"
          icon={AlertTriangle}
          title="Open Issues"
          loading={isLoading}
          value={s && s.open_issues + s.in_progress_issues}
          hint={s && `${s.critical_open} critical, ${s.in_progress_issues} being worked on`}
        />
        <StatCard
          color="green"
          icon={CheckCircle}
          title="QA Pass Rate"
          loading={isLoading}
          value={s?.pass_rate != null ? `${s.pass_rate}%` : "—"}
          hint={s && `${s.qa_passed} passed, ${s.qa_rejected} rejected`}
        />
        <StatCard color="blue" icon={ClipboardCheck} title="Awaiting Inspection" loading={isLoading} value={s?.awaiting_inspection} hint="Completed tasks not yet inspected" />
        <StatCard
          color="amber"
          icon={FileCheck}
          title="Avg. Resolution Time"
          loading={isLoading}
          value={s?.avg_resolution_days != null ? `${s.avg_resolution_days} days` : "—"}
          hint={s && `${s.resolved_issues} issues resolved`}
        />
      </StatGrid>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })} className="space-y-6">
        <TabsList className="tabs-enhanced">
          <TabsTrigger value="issues">Quality Issues</TabsTrigger>
          <TabsTrigger value="inspections">
            Inspections
            {!!s?.awaiting_inspection && <span className="ml-1.5 rounded-full bg-purple-500 px-1.5 text-[10px] font-semibold text-white">{s.awaiting_inspection}</span>}
          </TabsTrigger>
          <TabsTrigger value="resolved">Resolved</TabsTrigger>
        </TabsList>
        <TabsContent value="issues">
          <SectionCard title="Quality Issues" description="Open and in-progress non-conformances.">
            <IssuesTable unresolved />
          </SectionCard>
        </TabsContent>
        <TabsContent value="inspections">
          <SectionCard title="Inspections" description="Completed tasks waiting for QA. Rejecting logs an issue and sends the task back for rework.">
            <TasksTable tasks={awaiting.data} isLoading={awaiting.isLoading} error={awaiting.error} mode="qa" empty="Nothing waiting for inspection" />
          </SectionCard>
        </TabsContent>
        <TabsContent value="resolved">
          <SectionCard title="Resolved Issues" description="Closed quality issues.">
            <IssuesTable status="Resolved" />
          </SectionCard>
        </TabsContent>
      </Tabs>
      <IssueDialog open={reportOpen} onOpenChange={setReportOpen} />
    </Page>
  )
}
