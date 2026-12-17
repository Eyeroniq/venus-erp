import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { CheckCircle2, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2, Truck, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { Empty, ErrorState, Facts, Field, Page, PageHeader, Pill, Progress, Section } from "@/components/common"
import { useConfirm } from "@/components/confirm-dialog"
import { DrawingDialog, FormDialog, TaskDialog } from "@/components/erp-forms"
import { TasksTable } from "@/components/tasks-table"
import { useAuth } from "@/lib/auth"
import { daysUntil, dueLabel, fmtDate, fmtMoney, isoDate, toDate } from "@/lib/format"
import { useDeleteDrawing, useDeletePurchaseOrder, usePurchaseOrder, useTasks, useUpdateDrawing, useUpdatePurchaseOrder } from "@/lib/queries"
import type { Drawing, PurchaseOrderDetail } from "@/lib/types"
import { OrderStatus } from "./purchase-page"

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
        deadline && update.mutate({ id: po.po_id, deadline_date: isoDate(deadline), price: Number(price), notes: notes || null }, { onSuccess: () => onOpenChange(false) })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Deadline">
          <DatePicker date={deadline} setDate={setDeadline} />
        </Field>
        <Field label="Order value (₹)" htmlFor="eo-price">
          <Input id="eo-price" type="number" inputMode="decimal" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </Field>
      </div>
      <Field label="Notes" htmlFor="eo-notes">
        <Textarea id="eo-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </FormDialog>
  )
}

function DrawingCard({ d, onEdit, onAssign }: { d: Drawing; onEdit: () => void; onAssign: () => void }) {
  const update = useUpdateDrawing()
  const del = useDeleteDrawing()
  const confirm = useConfirm()
  const { can } = useAuth()
  const ready = !d.dispatch && d.task_total > 0 && d.task_done === d.task_total
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-rule p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-md font-semibold">{d.drawing_name}</h3>
          <p className="text-sm text-ink-3 tnum">{d.drawing_id}</p>
        </div>
        {d.dispatch ? <Pill tone="success">Dispatched</Pill> : ready ? <Pill tone="signal">Ready to dispatch</Pill> : <Pill tone="info">In production</Pill>}
      </header>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-2">
        {d.task_types.length ? (
          d.task_types.map((t, i) => (
            <li key={t.task_type_id} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden className="text-ink-3">›</span>}
              {t.task_type_name}
            </li>
          ))
        ) : (
          <li className="text-ink-3">No operations listed</li>
        )}
      </ol>
      <Progress done={d.task_done} total={d.task_total} percent={d.progress} />
      <footer className="mt-auto flex items-center gap-2">
        {!d.dispatch && can("tasks.manage") && (
          <Button size="sm" variant="outline" onClick={onAssign}>
            <Plus /> Assign task
          </Button>
        )}
        {can("drawings.write") && (
          <Button size="sm" variant={ready ? "default" : "outline"} onClick={() => update.mutate({ id: d.drawing_id, dispatch: !d.dispatch })}>
            {d.dispatch ? <Undo2 /> : <Truck />}
            {d.dispatch ? "Undo dispatch" : "Dispatch"}
          </Button>
        )}
        {can("drawings.write") && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label={`More actions for ${d.drawing_id}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil /> Edit drawing
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={async () => {
                if (await confirm({ title: `Delete ${d.drawing_id}?`, description: `Its ${d.task_total} tasks are deleted too.`, confirmLabel: "Delete drawing", destructive: true }))
                  del.mutate(d.drawing_id)
              }}
            >
              <Trash2 /> Delete drawing
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        )}
      </footer>
    </article>
  )
}

export default function PurchaseOrderDetailPage() {
  const { poId } = useParams()
  const navigate = useNavigate()
  const { data: po, isLoading, error, refetch } = usePurchaseOrder(poId)
  const tasks = useTasks({ po_id: poId })
  const update = useUpdatePurchaseOrder()
  const del = useDeletePurchaseOrder()
  const confirm = useConfirm()
  const { can } = useAuth()

  const [editOpen, setEditOpen] = useState(false)
  const [drawingDialog, setDrawingDialog] = useState<{ open: boolean; drawing: Drawing | null }>({ open: false, drawing: null })
  const [taskDrawing, setTaskDrawing] = useState<string | undefined>()
  const [taskOpen, setTaskOpen] = useState(false)

  if (isLoading)
    return (
      <Page>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-20" />
        <Skeleton className="h-48" />
      </Page>
    )
  if (error || !po)
    return (
      <Page>
        <ErrorState error={error} onRetry={() => refetch()} />
        <Button variant="outline" asChild>
          <Link to="/purchase">Back to purchase orders</Link>
        </Button>
      </Page>
    )

  const overdue = !po.status && daysUntil(po.deadline_date) < 0
  const openDrawings = po.drawings.filter((d) => !d.dispatch).length
  // one filled button per view: completing the order is the main action only once everything has shipped
  const readyToComplete = !po.status && po.drawings.length > 0 && openDrawings === 0

  return (
    <Page>
      <PageHeader
        title={<span className="tnum">{po.po_id}</span>}
        status={<OrderStatus o={po} />}
        description={`${po.company_name}. Received ${fmtDate(po.created_at)}, updated ${fmtDate(po.updated_at)}.`}
        actions={
          <>
            {can("orders.write") && (
              <>
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  <Pencil /> Edit
                </Button>
                <Button variant={readyToComplete ? "default" : "outline"} onClick={() => update.mutate({ id: po.po_id, status: !po.status })}>
                  {po.status ? <RotateCcw /> : <CheckCircle2 />}
                  {po.status ? "Reopen order" : "Mark completed"}
                </Button>
              </>
            )}
            {can("orders.delete") && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More order actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  className="text-danger focus:text-danger"
                  onClick={async () => {
                    if (await confirm({ title: `Delete ${po.po_id}?`, description: "Its drawings and tasks are deleted too. This cannot be undone.", confirmLabel: "Delete order", destructive: true }))
                      del.mutate(po.po_id, { onSuccess: () => navigate("/purchase") })
                  }}
                >
                  <Trash2 /> Delete order
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            )}
          </>
        }
      />

      <Facts
        items={[
          { label: "Customer", value: po.company_name },
          { label: "Deadline", value: fmtDate(po.deadline_date), hint: po.status ? "Order completed" : dueLabel(po.deadline_date), tone: overdue ? "danger" : undefined },
          { label: "Order value", value: fmtMoney(po.price) },
          {
            label: "Progress",
            value: <Progress done={po.task_done} total={po.task_total} percent={po.progress} />,
            hint: `${po.dispatched_count} of ${po.drawing_count} drawings dispatched`,
          },
        ]}
      />

      {po.notes && (
        <p className="max-w-[75ch] rounded-lg bg-paper-2 px-4 py-3 text-base text-ink-2">
          <span className="font-medium text-foreground">Notes. </span>
          {po.notes}
        </p>
      )}

      <Section
        title="Drawings"
        description={`${po.drawing_count} parts on this order, ${openDrawings} still in production.`}
        actions={
          can("drawings.write") && (
            <Button size="sm" variant="outline" onClick={() => setDrawingDialog({ open: true, drawing: null })}>
              <Plus /> Add drawing
            </Button>
          )
        }
      >
        {po.drawings.length === 0 ? (
          <Empty
            title="No drawings on this order"
            description="Add the parts to manufacture so tasks can be assigned to the shop floor."
            action={
              can("drawings.write") && (
                <Button size="sm" onClick={() => setDrawingDialog({ open: true, drawing: null })}>
                  Add drawing
                </Button>
              )
            }
          />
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
      </Section>

      <Section title="Tasks" description="Every production task on this order.">
        <TasksTable
          tasks={tasks.data}
          isLoading={tasks.isLoading}
          error={tasks.error}
          onRetry={() => tasks.refetch()}
          empty={{ title: "No tasks yet", description: "Assign a task from a drawing above to start production." }}
          toolbar={
            openDrawings > 0 &&
            can("tasks.manage") && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setTaskDrawing(undefined)
                  setTaskOpen(true)
                }}
              >
                <Plus /> Assign task
              </Button>
            )
          }
        />
      </Section>

      <EditOrderDialog po={po} open={editOpen} onOpenChange={setEditOpen} />
      <DrawingDialog open={drawingDialog.open} onOpenChange={(o) => setDrawingDialog({ ...drawingDialog, open: o })} poId={po.po_id} drawing={drawingDialog.drawing} />
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} poId={po.po_id} drawingId={taskDrawing} />
    </Page>
  )
}
