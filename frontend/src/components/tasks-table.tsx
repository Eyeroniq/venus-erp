import { useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { CheckCircle, MoreHorizontal, RotateCcw, ShieldCheck, ShieldX, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Field, TaskStatusPill } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { dueLabel, fmtDate, fmtNumber } from "@/lib/format"
import { useDeleteTask, useSetTaskStatus, useTaskQA } from "@/lib/queries"
import type { Severity, Task } from "@/lib/types"
import { cn } from "@/lib/utils"

type Mode = "manage" | "worker" | "qa"

export function RejectDialog({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const qa = useTaskQA()
  const [notes, setNotes] = useState("")
  const [severity, setSeverity] = useState<Severity>("Medium")
  return (
    <FormDialog
      open={!!task}
      onOpenChange={(o) => {
        if (!o) {
          onClose()
          setNotes("")
          setSeverity("Medium")
        }
      }}
      title={`Reject ${task?.task_id}`}
      description="A quality issue is logged and the task goes back to the worker for rework."
      submitLabel="Reject task"
      busy={qa.isPending}
      onSubmit={() => task && qa.mutate({ id: task.task_id, passed: false, notes: notes || undefined, severity }, { onSuccess: onClose })}
    >
      <Field label="Severity">
        <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["Low", "Medium", "High", "Critical"].map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="What is wrong?">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Measured values, defect description…" />
      </Field>
    </FormDialog>
  )
}

export function TasksTable({
  tasks,
  isLoading,
  error,
  mode = "manage",
  hideDrawing,
  hideAssignee,
  toolbar,
  empty,
}: {
  tasks: Task[] | undefined
  isLoading?: boolean
  error?: Error | null
  mode?: Mode
  hideDrawing?: boolean
  hideAssignee?: boolean
  toolbar?: ReactNode
  empty?: ReactNode
}) {
  const setStatus = useSetTaskStatus()
  const qa = useTaskQA()
  const del = useDeleteTask()
  const confirm = useConfirm()
  const [rejecting, setRejecting] = useState<Task | null>(null)

  const columns: Column<Task>[] = [
    {
      header: "Task",
      cell: (t) => (
        <div className="min-w-[160px]">
          <div className="font-medium text-gray-800 dark:text-white">{t.task_type_name}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{t.task_id}</div>
          {t.details && <div className="mt-1 max-w-[260px] truncate text-xs text-gray-500" title={t.details}>{t.details}</div>}
        </div>
      ),
    },
  ]
  if (!hideDrawing)
    columns.push({
      header: "Drawing / Order",
      cell: (t) => (
        <div>
          <div className="text-gray-800 dark:text-gray-200">{t.drawing_name}</div>
          <div className="text-xs text-gray-500">
            {t.drawing_id} ·{" "}
            <Link to={`/purchase/${t.po_id}`} className="text-blue-600 hover:underline dark:text-blue-400">
              {t.po_id}
            </Link>{" "}
            · {t.company_name}
          </div>
        </div>
      ),
    })
  if (!hideAssignee)
    columns.push({
      header: "Assigned To",
      cell: (t) => (
        <div>
          <div>{t.user_full_name ?? t.username}</div>
          <div className="text-xs text-gray-500">{t.user_id}</div>
        </div>
      ),
    })
  columns.push(
    {
      header: "Due",
      cell: (t) => (
        <div>
          <div className={cn(t.is_overdue && "text-red-600 dark:text-red-400 font-medium")}>{fmtDate(t.due_date)}</div>
          <div className="text-xs text-gray-500">{t.status ? `Done ${fmtDate(t.completed_at)}` : dueLabel(t.due_date)}</div>
        </div>
      ),
    },
    {
      header: "Materials",
      cell: (t) =>
        t.materials.length ? (
          <div className="text-xs">
            {t.materials.map((m) => (
              <div key={m.material_id}>
                {m.material_name}: {fmtNumber(m.quantity_used)} {m.unit}
              </div>
            ))}
          </div>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    { header: "Status", cell: (t) => <TaskStatusPill status={t.status} qa={t.qa_status} overdue={t.is_overdue} /> },
  )

  if (mode === "worker")
    columns.push({
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (t) =>
        t.status ? (
          t.qa_status ? (
            <span className="text-xs text-gray-500">Approved</span>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ id: t.task_id, status: false })}>
              <RotateCcw className="mr-1 h-4 w-4" /> Reopen
            </Button>
          )
        ) : (
          <Button size="sm" className="bg-blue-500 hover:bg-blue-600 text-white" onClick={() => setStatus.mutate({ id: t.task_id, status: true })}>
            <CheckCircle className="mr-1 h-4 w-4" /> Mark complete
          </Button>
        ),
    })
  else if (mode === "qa")
    columns.push({
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (t) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" className="bg-green-500 hover:bg-green-600 text-white" onClick={() => qa.mutate({ id: t.task_id, passed: true })}>
            <ShieldCheck className="mr-1 h-4 w-4" /> Pass
          </Button>
          <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950" onClick={() => setRejecting(t)}>
            <ShieldX className="mr-1 h-4 w-4" /> Reject
          </Button>
        </div>
      ),
    })
  else
    columns.push({
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (t) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open menu</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[190px]">
            <DropdownMenuLabel>{t.task_id}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => setStatus.mutate({ id: t.task_id, status: !t.status })}>
              {t.status ? <RotateCcw className="mr-2 h-4 w-4 text-amber-500" /> : <CheckCircle className="mr-2 h-4 w-4 text-green-500" />}
              {t.status ? "Reopen task" : "Mark complete"}
            </DropdownMenuItem>
            {t.status && !t.qa_status && (
              <>
                <DropdownMenuItem onClick={() => qa.mutate({ id: t.task_id, passed: true })}>
                  <ShieldCheck className="mr-2 h-4 w-4 text-green-500" /> Pass QA
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setRejecting(t)}>
                  <ShieldX className="mr-2 h-4 w-4 text-red-500" /> Reject QA
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-600 dark:text-red-400"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Delete ${t.task_id}?`,
                    description: t.materials.length ? "Materials issued to this task will be returned to inventory." : undefined,
                    confirmLabel: "Delete task",
                    destructive: true,
                  })
                )
                  del.mutate(t.task_id)
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete task
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    })

  return (
    <>
      <DataTable
        rows={tasks}
        columns={columns}
        rowKey={(t) => t.task_id}
        isLoading={isLoading}
        error={error}
        searchText={(t) => `${t.task_id} ${t.task_type_name} ${t.drawing_name} ${t.drawing_id} ${t.po_id} ${t.company_name} ${t.user_full_name ?? ""} ${t.username}`}
        searchPlaceholder="Search tasks…"
        toolbar={toolbar}
        empty={empty ?? "No tasks"}
      />
      <RejectDialog task={rejecting} onClose={() => setRejecting(null)} />
    </>
  )
}
