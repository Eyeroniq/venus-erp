import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Plus, Truck, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Empty, Loading, Metric, Metrics, Page, PageHeader, Pill, Progress } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { TaskDialog } from "@/components/erp-forms"
import { TasksTable } from "@/components/tasks-table"
import { useAuth } from "@/lib/auth"
import { daysUntil, dueLabel, fmtDate, fmtNumber } from "@/lib/format"
import { useDrawings, useProductionStats, useTasks, useTaskTypes, useUpdateDrawing } from "@/lib/queries"
import type { Drawing } from "@/lib/types"
import { cn } from "@/lib/utils"
import { ProductionSchedule } from "./production-schedule"

function DrawingStatus({ d }: { d: Drawing }) {
  if (d.dispatch) return <Pill tone="success">Dispatched</Pill>
  if (d.task_total > 0 && d.task_done === d.task_total) return <Pill tone="signal">Ready to dispatch</Pill>
  if (d.task_total === 0) return <Pill tone="neutral">Not started</Pill>
  return <Pill tone="info">In production</Pill>
}

function ProductionOrders({ onAssign }: { onAssign: (drawingId: string) => void }) {
  const q = useDrawings()
  const update = useUpdateDrawing()
  const { can } = useAuth()
  const columns: Column<Drawing>[] = [
    {
      header: "Drawing no.",
      cell: (d) => (
        <div className="min-w-[160px]">
          <div className="whitespace-nowrap font-semibold tnum">{d.part_number || d.drawing_name}</div>
          <div className="text-sm text-ink-3">{d.part_number ? d.drawing_name : d.drawing_id}</div>
        </div>
      ),
    },
    {
      header: "Order",
      cell: (d) => (
        <div>
          <Link to={`/purchase/${d.po_id}`} className="tnum hover:underline">
            {d.po_id}
          </Link>
          <div className="text-sm text-ink-3">{d.company_name}</div>
        </div>
      ),
    },
    {
      header: "Qty",
      numeric: true,
      cell: (d) => (
        <span className="whitespace-nowrap font-medium tnum">
          {fmtNumber(d.quantity)} <span className="font-normal text-ink-3">{d.unit}</span>
        </span>
      ),
    },
    {
      header: "Route",
      cell: (d) => <div className="max-w-[240px] text-sm text-ink-2">{d.task_types.map((t) => t.task_type_name).join(" › ") || "No operations"}</div>,
    },
    { header: "Tasks", cell: (d) => <Progress done={d.task_done} total={d.task_total} percent={d.progress} /> },
    {
      header: "Due",
      cell: (d) => (
        <div className="whitespace-nowrap">
          <div>{fmtDate(d.due_date)}</div>
          {!d.dispatch && (
            <div className={cn("text-sm", daysUntil(d.due_date) < 0 ? "font-medium text-danger" : "text-ink-3")}>{dueLabel(d.due_date)}</div>
          )}
        </div>
      ),
    },
    { header: "Status", cell: (d) => <DrawingStatus d={d} /> },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (d) => (
        <div className="flex justify-end gap-1.5">
          {!d.dispatch && can("tasks.manage") && (
            <Button size="sm" variant="ghost" onClick={() => onAssign(d.drawing_id)}>
              <Plus /> Task
            </Button>
          )}
          {can("drawings.write") && (
            <Button size="sm" variant="outline" onClick={() => update.mutate({ id: d.drawing_id, dispatch: !d.dispatch })}>
              {d.dispatch ? <Undo2 /> : <Truck />}
              {d.dispatch ? "Undo" : "Dispatch"}
            </Button>
          )}
        </div>
      ),
    },
  ]
  return (
    <DataTable
      rows={q.data}
      columns={columns}
      rowKey={(d) => d.drawing_id}
      isLoading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      searchText={(d) => `${d.drawing_id} ${d.drawing_name} ${d.part_number ?? ""} ${d.po_id} ${d.company_name}`}
      searchPlaceholder="Filter drawings"
      searchParam="q"
      empty={{ title: "No drawings yet", description: "Drawings are added on purchase orders. Each one becomes a production order here." }}
    />
  )
}

function WorkCenters() {
  const { data: stats, isLoading } = useProductionStats()
  const { data: types = [] } = useTaskTypes()
  if (isLoading) return <Loading rows={4} />
  if (!types.length) return <Empty title="No work centers" description="Add operation types in Settings." />
  const counts = new Map(stats?.tasks_by_type.map((t) => [t.task_type_name, t]))
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2 xl:grid-cols-3">
      {types.map((t) => {
        const c = counts.get(t.task_type_name)
        const open = c?.open ?? 0
        return (
          <li key={t.task_type_id} className="flex items-start justify-between gap-4 border-b border-rule py-3">
            <div className="min-w-0">
              <div className="font-medium">{t.task_type_name}</div>
              <p className="text-sm text-ink-3">{t.task_type_details}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className={cn("text-base font-medium tnum", !open && "text-ink-3")}>{open ? `${open} open` : "Idle"}</div>
              <div className="text-sm text-ink-3 tnum">{c?.done ?? 0} done</div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function ProductionPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "schedule"
  const { data: s, isLoading } = useProductionStats()
  const tasks = useTasks()
  const [assign, setAssign] = useState<{ open: boolean; drawingId?: string }>({ open: false })
  const diff = s ? s.completed_today - s.completed_yesterday : 0

  return (
    <Page>
      <PageHeader
        title="Production"
        description="What is on the shop floor this week, by work center and by drawing."
        actions={
          can("tasks.manage") && (
            <Button onClick={() => setAssign({ open: true })}>
              <Plus /> Assign task
            </Button>
          )
        }
      />
      <Metrics>
        <Metric label="Drawings in production" loading={isLoading} value={s?.active_drawings} context={s && `${s.open_tasks} open tasks`} to="/production?tab=orders" />
        <Metric
          label="Completed today"
          loading={isLoading}
          value={s?.completed_today}
          context={s && (diff === 0 ? "Same as yesterday" : `${diff > 0 ? "+" : ""}${diff} on yesterday`)}
        />
        <Metric
          label="Overdue tasks"
          loading={isLoading}
          value={s?.overdue_tasks}
          context={s && (s.overdue_tasks ? "Open past their due date" : "All on schedule")}
          tone={s?.overdue_tasks ? "danger" : undefined}
          to="/production?tab=tasks"
        />
        <Metric
          label="Work centers busy"
          loading={isLoading}
          value={s && `${s.busy_work_centers} of ${s.work_centers}`}
          context={s && `${s.work_centers - s.busy_work_centers} idle`}
          to="/production?tab=workcenters"
        />
      </Metrics>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
          <TabsTrigger value="orders">Drawings</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="workcenters">Work centers</TabsTrigger>
        </TabsList>
        <TabsContent value="schedule">
          <ProductionSchedule />
        </TabsContent>
        <TabsContent value="orders">
          <ProductionOrders onAssign={(drawingId) => setAssign({ open: true, drawingId })} />
        </TabsContent>
        <TabsContent value="tasks">
          <TasksTable
            tasks={tasks.data}
            isLoading={tasks.isLoading}
            error={tasks.error}
            onRetry={() => tasks.refetch()}
            empty={{ title: "No tasks yet", description: "Assign a task to put a drawing's operation on the shop floor." }}
          />
        </TabsContent>
        <TabsContent value="workcenters">
          <WorkCenters />
        </TabsContent>
      </Tabs>
      <TaskDialog open={assign.open} onOpenChange={(o) => setAssign({ ...assign, open: o })} drawingId={assign.drawingId} />
    </Page>
  )
}
