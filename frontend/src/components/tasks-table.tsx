import { useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { Check, MoreHorizontal, RotateCcw, ShieldCheck, ShieldX, Trash2 } from "lucide-react"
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
import { Field, Nil, TaskStatusPill } from "@/components/common"
import { DataTable, type Column, type EmptySpec } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { useAuth } from "@/lib/auth"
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
      destructive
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
      <Field label="What is wrong" htmlFor="reject-notes" hint="Measured values and where the defect is.">
        <Textarea id="reject-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Bore measured 20.06 mm, tolerance 20.00 ± 0.02" />
      </Field>
    </FormDialog>
  )
}

export function TasksTable({
  tasks,
  isLoading,
  error,
  onRetry,
  mode = "manage",
  hideDrawing,
  hideAssignee,
  toolbar,
  empty,
}: {
  tasks: Task[] | undefined
  isLoading?: boolean
  error?: Error | null
  onRetry?: () => void
  mode?: Mode
  hideDrawing?: boolean
  hideAssignee?: boolean
  toolbar?: ReactNode
  empty?: EmptySpec | string
}) {
  const setStatus = useSetTaskStatus()
  const qa = useTaskQA()
  const del = useDeleteTask()
  const confirm = useConfirm()
  const [rejecting, setRejecting] = useState<Task | null>(null)
  const { user, can } = useAuth()
  // mirrors the API: your own tasks, or anyone's with tasks.update_any; QA-passed tasks need a supervisor
  const canSetStatus = (t: Task) => can("tasks.update_any") || t.user_id === user?.user_id
  const canReopen = (t: Task) => canSetStatus(t) && (!t.qa_status || can("tasks.update_any"))
  const canInspect = can("tasks.inspect")
  const canManage = can("tasks.manage")

  const columns: Column<Task>[] = [
    {
      header: "Task",
      cell: (t) => (
        <div className="min-w-[150px]">
          <div className="font-medium">{t.task_type_name}</div>
          <div className="text-sm text-ink-3 tnum">{t.task_id}</div>
          {t.details && (
            <div className="mt-0.5 max-w-[260px] truncate text-sm text-ink-3" title={t.details}>
              {t.details}
            </div>
          )}
        </div>
      ),
    },
  ]
  if (!hideDrawing)
    columns.push({
      header: "Drawing",
      cell: (t) => (
        <div className="min-w-0">
          <div className="truncate">{t.drawing_name}</div>
          <div className="text-sm text-ink-3 tnum">
            {t.drawing_id} ·{" "}
            <Link to={`/purchase/${t.po_id}`} className="hover:text-foreground hover:underline">
              {t.po_id}
            </Link>
          </div>
        </div>
      ),
    })
  if (!hideAssignee)
    columns.push({
      header: "Assigned to",
      cell: (t) => (
        <Link to={`/worker?user=${t.user_id}`} className="whitespace-nowrap hover:underline">
          {t.user_full_name ?? t.username}
        </Link>
      ),
    })
  columns.push(
    {
      header: "Due",
      cell: (t) => (
        <div className="whitespace-nowrap">
          <div>{fmtDate(t.due_date)}</div>
          <div className={cn("text-sm", t.is_overdue ? "font-medium text-danger" : "text-ink-3")}>
            {t.status ? `Done ${fmtDate(t.completed_at)}` : dueLabel(t.due_date)}
          </div>
        </div>
      ),
    },
    {
      header: "Materials",
      cell: (t) =>
        t.materials.length ? (
          <div className="text-sm text-ink-2">
            {t.materials.map((m) => (
              <div key={m.material_id} className="whitespace-nowrap">
                {m.material_name} <span className="text-ink-3 tnum">{fmtNumber(m.quantity_used)} {m.unit}</span>
              </div>
            ))}
          </div>
        ) : (
          <Nil />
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
          t.qa_status && !canReopen(t) ? (
            <span className="text-sm text-ink-3">Approved</span>
          ) : canReopen(t) ? (
            <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: t.task_id, status: false })}>
              <RotateCcw /> Reopen
            </Button>
          ) : null
        ) : canSetStatus(t) ? (
          <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ id: t.task_id, status: true })}>
            <Check /> Mark done
          </Button>
        ) : (
          <span className="text-sm text-ink-3">Assigned to {t.user_full_name?.split(" ")[0] ?? t.username}</span>
        ),
    })
  else if (mode === "qa")
    columns.push({
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (t) =>
        !canInspect ? (
          <span className="whitespace-nowrap text-sm text-ink-3">QA inspects this</span>
        ) : (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => qa.mutate({ id: t.task_id, passed: true })}>
            <ShieldCheck /> Pass
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setRejecting(t)}>
            <ShieldX /> Reject
          </Button>
        </div>
        ),
    })
  else
    columns.push({
      header: <span className="sr-only">Actions</span>,
      className: "w-10",
      cell: (t) =>
        !(canSetStatus(t) || (canInspect && t.status && !t.qa_status) || canManage) ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${t.task_id}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel className="text-sm font-medium text-ink-3 tnum">{t.task_id}</DropdownMenuLabel>
            {(t.status ? canReopen(t) : canSetStatus(t)) && (
              <DropdownMenuItem onClick={() => setStatus.mutate({ id: t.task_id, status: !t.status })}>
                {t.status ? <RotateCcw /> : <Check />}
                {t.status ? "Reopen task" : "Mark done"}
              </DropdownMenuItem>
            )}
            {canInspect && t.status && !t.qa_status && (
              <>
                <DropdownMenuItem onClick={() => qa.mutate({ id: t.task_id, passed: true })}>
                  <ShieldCheck /> Pass inspection
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setRejecting(t)}>
                  <ShieldX /> Reject inspection
                </DropdownMenuItem>
              </>
            )}
            {canManage && <DropdownMenuSeparator />}
            {canManage && (
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Delete ${t.task_id}?`,
                    description: t.materials.length ? "Materials issued to this task go back into stock." : "This cannot be undone.",
                    confirmLabel: "Delete task",
                    destructive: true,
                  })
                )
                  del.mutate(t.task_id)
              }}
            >
              <Trash2 /> Delete task
            </DropdownMenuItem>
            )}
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
        onRetry={onRetry}
        searchText={(t) => `${t.task_id} ${t.task_type_name} ${t.drawing_name} ${t.drawing_id} ${t.po_id} ${t.company_name} ${t.user_full_name ?? ""} ${t.username}`}
        searchPlaceholder="Filter tasks"
        toolbar={toolbar}
        empty={empty ?? "No tasks"}
      />
      <RejectDialog task={rejecting} onClose={() => setRejecting(null)} />
    </>
  )
}
