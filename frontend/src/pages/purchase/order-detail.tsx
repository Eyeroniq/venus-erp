import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, CheckCircle, FileEdit, Plus, RotateCcw, Trash2, Truck, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Empty, ErrorState, Field, Loading, Page, PageHeader, Pill, ProgressBar, SectionCard } from "@/components/common"
import { useConfirm } from "@/components/confirm-dialog"
import { DrawingDialog, FormDialog, TaskDialog } from "@/components/erp-forms"
import { TasksTable } from "@/components/tasks-table"
import { daysUntil, dueLabel, fmtDate, fmtMoney, isoDate, toDate } from "@/lib/format"
import { useDeleteDrawing, useDeletePurchaseOrder, usePurchaseOrder, useTasks, useUpdateDrawing, useUpdatePurchaseOrder } from "@/lib/queries"
import type { Drawing, PurchaseOrderDetail } from "@/lib/types"
import { cn } from "@/lib/utils"

function EditOrderDialog({ po, open, onOpenChange }: { po: PurchaseOrderDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const update = useUpdatePurchaseOrder()
  const [deadline, setDeadline] = useState<Date | undefined>()
  const [price, setPrice] = useState("")
  const [notes, setNotes] = useState("")
  useEffect(() => {
    if (open) {
      setDeadline(toDate(po.deadline_date))
      setPrice(String(po.price))
      setNotes(po.notes ?? "")
    }
  }, [open, po])
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit ${po.po_id}`}
      submitLabel="Save changes"
      busy={update.isPending}
      onSubmit={() =>
        deadline &&
        update.mutate({ id: po.po_id, deadline_date: isoDate(deadline), price: Number(price), notes: notes || null }, { onSuccess: () => onOpenChange(false) })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Deadline">
          <DatePicker date={deadline} setDate={setDeadline} />
        </Field>
        <Field label="Order value (₹)">
          <Input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </FormDialog>
  )
}

function DrawingCard({ d, onEdit, onAssign }: { d: Drawing; onEdit: () => void; onAssign: () => void }) {
  const update = useUpdateDrawing()
  const del = useDeleteDrawing()
  const confirm = useConfirm()
  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm dark:bg-gray-800/60">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-gray-800 dark:text-white">{d.drawing_name}</div>
          <div className="text-xs text-gray-500">{d.drawing_id}</div>
        </div>
        {d.dispatch ? <Pill tone="green" icon="check">Dispatched</Pill> : <Pill tone="blue">In production</Pill>}
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {d.task_types.length ? (
          d.task_types.map((t) => (
            <span key={t.task_type_id} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-700 dark:text-gray-200">
              {t.task_type_name}
            </span>
          ))
        ) : (
          <span className="text-xs text-gray-400">No operations listed</span>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <ProgressBar value={d.progress} color={d.progress === 100 ? "green" : "blue"} />
        <span className="text-xs text-muted-foreground">
          {d.task_done}/{d.task_total} tasks done
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {!d.dispatch && (
          <Button size="sm" variant="outline" onClick={onAssign}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Assign task
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => update.mutate({ id: d.drawing_id, dispatch: !d.dispatch })}>
          {d.dispatch ? <Undo2 className="mr-1 h-3.5 w-3.5" /> : <Truck className="mr-1 h-3.5 w-3.5" />}
          {d.dispatch ? "Undo dispatch" : "Dispatch"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onEdit}>
          <FileEdit className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            if (
              await confirm({
                title: `Delete ${d.drawing_id}?`,
                description: `Its ${d.task_total} task(s) are deleted too.`,
                confirmLabel: "Delete drawing",
                destructive: true,
              })
            )
              del.mutate(d.drawing_id)
          }}
        >
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </Button>
      </div>
    </div>
  )
}

export default function PurchaseOrderDetailPage() {
  const { poId } = useParams()
  const navigate = useNavigate()
  const { data: po, isLoading, error } = usePurchaseOrder(poId)
  const tasks = useTasks({ po_id: poId })
  const update = useUpdatePurchaseOrder()
  const del = useDeletePurchaseOrder()
  const confirm = useConfirm()

  const [editOpen, setEditOpen] = useState(false)
  const [drawingDialog, setDrawingDialog] = useState<{ open: boolean; drawing: Drawing | null }>({ open: false, drawing: null })
  const [taskDrawing, setTaskDrawing] = useState<string | undefined>()
  const [taskOpen, setTaskOpen] = useState(false)

  if (isLoading) return <Page><Loading /></Page>
  if (error || !po)
    return (
      <Page>
        <ErrorState error={error} />
        <Button variant="outline" asChild>
          <Link to="/purchase">Back to orders</Link>
        </Button>
      </Page>
    )

  const overdue = !po.status && daysUntil(po.deadline_date) < 0

  return (
    <Page>
      <PageHeader
        title={`${po.po_id} · ${po.company_name}`}
        description={`Received ${fmtDate(po.created_at)} · last updated ${fmtDate(po.updated_at)}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/purchase">
                <ArrowLeft className="mr-2 h-4 w-4" /> Orders
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <FileEdit className="mr-2 h-4 w-4" /> Edit
            </Button>
            <Button className={po.status ? undefined : "btn-success-gradient"} variant={po.status ? "outline" : "default"} onClick={() => update.mutate({ id: po.po_id, status: !po.status })}>
              {po.status ? <RotateCcw className="mr-2 h-4 w-4" /> : <CheckCircle className="mr-2 h-4 w-4" />}
              {po.status ? "Reopen" : "Mark completed"}
            </Button>
            <Button
              variant="outline"
              className="text-red-600"
              onClick={async () => {
                if (await confirm({ title: `Delete ${po.po_id}?`, description: "Its drawings and tasks are deleted too.", confirmLabel: "Delete order", destructive: true }))
                  del.mutate(po.po_id, { onSuccess: () => navigate("/purchase") })
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        }
      />

      <div className="grid gap-6 md:grid-cols-4">
        {[
          { label: "Status", value: po.status ? <Pill tone="green" icon="check">Completed</Pill> : overdue ? <Pill tone="red" icon="alert">Overdue</Pill> : <Pill tone="blue">Open</Pill> },
          { label: "Deadline", value: fmtDate(po.deadline_date), sub: po.status ? undefined : dueLabel(po.deadline_date) },
          { label: "Order value", value: fmtMoney(po.price) },
          {
            label: "Progress",
            value: (
              <div className="flex items-center gap-2">
                <ProgressBar value={po.progress} color={po.progress === 100 ? "green" : "blue"} /> {po.progress}%
              </div>
            ),
            sub: `${po.task_done}/${po.task_total} tasks · ${po.dispatched_count}/${po.drawing_count} drawings dispatched`,
          },
        ].map((s) => (
          <div key={s.label} className="dashboard-card p-5">
            <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{s.label}</div>
            <div className="mt-2 text-lg font-semibold text-gray-800 dark:text-white">{s.value}</div>
            {s.sub && <div className={cn("mt-1 text-xs", overdue && s.label === "Deadline" ? "text-red-600" : "text-gray-500")}>{s.sub}</div>}
          </div>
        ))}
      </div>

      {po.notes && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="font-medium">Notes: </span>
          {po.notes}
        </div>
      )}

      <SectionCard
        title="Drawings"
        description="Parts on this order and the operations each one needs."
        actions={
          <Button size="sm" onClick={() => setDrawingDialog({ open: true, drawing: null })}>
            <Plus className="mr-1 h-4 w-4" /> Add drawing
          </Button>
        }
      >
        {po.drawings.length === 0 ? (
          <Empty>No drawings on this order yet</Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {po.drawings.map((d) => (
              <DrawingCard
                key={d.drawing_id}
                d={d}
                onEdit={() => setDrawingDialog({ open: true, drawing: d })}
                onAssign={() => {
                  setTaskDrawing(d.drawing_id)
                  setTaskOpen(true)
                }}
              />
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Tasks" description="All production tasks for this order.">
        <TasksTable
          tasks={tasks.data}
          isLoading={tasks.isLoading}
          error={tasks.error}
          empty="No tasks assigned yet — use “Assign task” on a drawing."
          toolbar={
            po.drawings.some((d) => !d.dispatch) && (
              <Button
                size="sm"
                onClick={() => {
                  setTaskDrawing(undefined)
                  setTaskOpen(true)
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> Assign task
              </Button>
            )
          }
        />
      </SectionCard>

      <EditOrderDialog po={po} open={editOpen} onOpenChange={setEditOpen} />
      <DrawingDialog open={drawingDialog.open} onOpenChange={(o) => setDrawingDialog({ ...drawingDialog, open: o })} poId={po.po_id} drawing={drawingDialog.drawing} />
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} poId={po.po_id} drawingId={taskDrawing} />
    </Page>
  )
}
