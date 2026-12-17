import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { AlertTriangle, Calendar, Plus, Settings, Truck, Undo2, Workflow } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Loading, Page, PageHeader, Pill, ProgressBar, SectionCard, StatCard, StatGrid } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { TaskDialog } from "@/components/erp-forms"
import { TasksTable } from "@/components/tasks-table"
import { daysUntil, dueLabel, fmtDate } from "@/lib/format"
import { useDrawings, useProductionStats, useTasks, useTaskTypes, useUpdateDrawing } from "@/lib/queries"
import type { Drawing } from "@/lib/types"
import { cn } from "@/lib/utils"
import { ProductionSchedule } from "./production-schedule"

function ProductionOrders({ onAssign }: { onAssign: (drawingId: string) => void }) {
  const { data, isLoading, error } = useDrawings()
  const update = useUpdateDrawing()
  const columns: Column<Drawing>[] = [
    {
      header: "Drawing",
      cell: (d) => (
        <div>
          <div className="font-medium text-gray-800 dark:text-white">{d.drawing_name}</div>
          <div className="text-xs text-gray-500">{d.drawing_id}</div>
        </div>
      ),
    },
    {
      header: "Order",
      cell: (d) => (
        <div>
          <Link to={`/purchase/${d.po_id}`} className="text-blue-600 hover:underline dark:text-blue-400">
            {d.po_id}
          </Link>
          <div className="text-xs text-gray-500">{d.company_name}</div>
        </div>
      ),
    },
    {
      header: "Operations",
      cell: (d) => <div className="max-w-[220px] text-xs text-gray-600 dark:text-gray-300">{d.task_types.map((t) => t.task_type_name).join(" → ") || "—"}</div>,
    },
    {
      header: "Progress",
      cell: (d) => (
        <div className="flex items-center gap-2">
          <ProgressBar value={d.progress} color={d.progress === 100 ? "green" : "blue"} />
          <span className="text-xs text-muted-foreground">
            {d.task_done}/{d.task_total}
          </span>
        </div>
      ),
    },
    {
      header: "Due",
      cell: (d) => (
        <div>
          <div>{fmtDate(d.deadline_date)}</div>
          {!d.dispatch && <div className={cn("text-xs", daysUntil(d.deadline_date) < 0 ? "text-red-600 font-medium" : "text-gray-500")}>{dueLabel(d.deadline_date)}</div>}
        </div>
      ),
    },
    {
      header: "Status",
      cell: (d) =>
        d.dispatch ? (
          <Pill tone="green" icon="check">Dispatched</Pill>
        ) : d.task_total > 0 && d.task_done === d.task_total ? (
          <Pill tone="purple">Ready to dispatch</Pill>
        ) : d.task_total === 0 ? (
          <Pill tone="gray">Not started</Pill>
        ) : (
          <Pill tone="blue">In Progress</Pill>
        ),
    },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (d) => (
        <div className="flex justify-end gap-2">
          {!d.dispatch && (
            <Button size="sm" variant="outline" onClick={() => onAssign(d.drawing_id)}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Task
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => update.mutate({ id: d.drawing_id, dispatch: !d.dispatch })}>
            {d.dispatch ? <Undo2 className="mr-1 h-3.5 w-3.5" /> : <Truck className="mr-1 h-3.5 w-3.5" />}
            {d.dispatch ? "Undo" : "Dispatch"}
          </Button>
        </div>
      ),
    },
  ]
  return (
    <DataTable
      rows={data}
      columns={columns}
      rowKey={(d) => d.drawing_id}
      isLoading={isLoading}
      error={error}
      searchText={(d) => `${d.drawing_id} ${d.drawing_name} ${d.po_id} ${d.company_name}`}
      searchPlaceholder="Search drawings…"
      empty="No drawings yet — add them on a purchase order"
    />
  )
}

function WorkCenters() {
  const { data: stats, isLoading } = useProductionStats()
  const { data: types = [] } = useTaskTypes()
  if (isLoading) return <Loading />
  const counts = new Map(stats?.tasks_by_type.map((t) => [t.task_type_name, t]))
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {types.map((t) => {
        const c = counts.get(t.task_type_name)
        const busy = (c?.open ?? 0) > 0
        return (
          <div key={t.task_type_id} className="rounded-xl border bg-white p-4 shadow-sm dark:bg-gray-800/60">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-gray-800 dark:text-white">{t.task_type_name}</div>
              <Pill tone={busy ? "blue" : "gray"}>{busy ? "Busy" : "Idle"}</Pill>
            </div>
            <p className="mt-1 text-xs text-gray-500">{t.task_type_details}</p>
            <div className="mt-3 flex gap-4 text-sm">
              <span>
                <span className="font-semibold">{c?.open ?? 0}</span> open
              </span>
              <span>
                <span className="font-semibold">{c?.done ?? 0}</span> completed
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function ProductionPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "schedule"
  const { data: s, isLoading } = useProductionStats()
  const tasks = useTasks()
  const [assign, setAssign] = useState<{ open: boolean; drawingId?: string }>({ open: false })

  const diff = s ? s.completed_today - s.completed_yesterday : 0
  return (
    <Page>
      <PageHeader
        title="Production Planning"
        actions={
          <Button className="btn-primary-gradient" onClick={() => setAssign({ open: true })}>
            <Plus className="mr-2 h-4 w-4" /> Assign Task
          </Button>
        }
      />
      <StatGrid>
        <StatCard color="blue" icon={Workflow} title="Drawings in Production" loading={isLoading} value={s?.active_drawings} hint={s && `${s.open_tasks} open tasks`} />
        <StatCard
          color="green"
          icon={Calendar}
          title="Completed Today"
          loading={isLoading}
          value={s?.completed_today}
          hint={s && `${diff >= 0 ? "+" : ""}${diff} vs yesterday`}
        />
        <StatCard color="amber" icon={AlertTriangle} title="Overdue Tasks" loading={isLoading} value={s?.overdue_tasks} hint="Open past their due date" />
        <StatCard
          color="purple"
          icon={Settings}
          title="Work Centers"
          loading={isLoading}
          value={s?.work_centers}
          hint={s && `${s.busy_work_centers} busy, ${s.work_centers - s.busy_work_centers} idle`}
        />
      </StatGrid>

      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })} className="space-y-6">
        <TabsList className="tabs-enhanced">
          <TabsTrigger value="schedule">Production Schedule</TabsTrigger>
          <TabsTrigger value="orders">Production Orders</TabsTrigger>
          <TabsTrigger value="tasks">All Tasks</TabsTrigger>
          <TabsTrigger value="workcenters">Work Centers</TabsTrigger>
        </TabsList>
        <TabsContent value="schedule">
          <SectionCard title="Production Schedule" description="Tasks per work center across the week, from assignment to due date.">
            <ProductionSchedule />
          </SectionCard>
        </TabsContent>
        <TabsContent value="orders">
          <SectionCard title="Production Orders" description="Every drawing being manufactured, with task progress and dispatch status.">
            <ProductionOrders onAssign={(drawingId) => setAssign({ open: true, drawingId })} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="tasks">
          <SectionCard title="All Tasks" description="Assign, complete and inspect production tasks.">
            <TasksTable tasks={tasks.data} isLoading={tasks.isLoading} error={tasks.error} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="workcenters">
          <SectionCard title="Work Centers" description="Operation types and their current load. Add new ones in the Admin Panel.">
            <WorkCenters />
          </SectionCard>
        </TabsContent>
      </Tabs>
      <TaskDialog open={assign.open} onOpenChange={(o) => setAssign({ ...assign, open: o })} drawingId={assign.drawingId} />
    </Page>
  )
}
