import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { CheckCircle2, ClipboardCheck, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2, Truck, Undo2 } from "lucide-react"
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
import { Empty, ErrorState, Facts, Field, Nil, Page, PageHeader, Pill, Progress, Section } from "@/components/common"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useConfirm } from "@/components/confirm-dialog"
import { DrawingDialog, FormDialog, TaskDialog } from "@/components/erp-forms"
import { JobCardRouteDialog } from "@/pages/job-cards/job-card-route-dialog"
import { TasksTable } from "@/components/tasks-table"
import { useAuth } from "@/lib/auth"
import { daysUntil, dueLabel, fmtDate, fmtMoney, fmtNumber, isoDate, toDate } from "@/lib/format"
import { cn } from "@/lib/utils"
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

function LineItems({ po, onEdit, onJobCard }: { po: PurchaseOrderDetail; onEdit: (d: Drawing) => void; onJobCard: (d: Drawing) => void }) {
  const update = useUpdateDrawing()
  const del = useDeleteDrawing()
  const confirm = useConfirm()
  const { can } = useAuth()
  const priced = po.drawings.some((d) => d.unit_price != null)
  const linesTotal = po.drawings.reduce((s, d) => s + (d.net_value ?? 0), 0)
  return (
    <Table className="min-w-[980px]">
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead>Drawing no.</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead className="text-right">Rate</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead>Due</TableHead>
          <TableHead>Job card</TableHead>
          <TableHead>Stage</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {po.drawings.map((d) => {
          const late = !d.dispatch && daysUntil(d.due_date) < 0
          return (
            <TableRow key={d.drawing_id}>
              <TableCell className="whitespace-nowrap tnum text-ink-3">{d.item_no ?? d.drawing_id}</TableCell>
              <TableCell>
                <div className="whitespace-nowrap font-semibold tnum">{d.part_number || d.drawing_name}</div>
                <div className="text-sm text-ink-3">
                  {[d.part_number && d.drawing_name, d.hsn_code && `HSN ${d.hsn_code}`].filter(Boolean).join(" · ")}
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-medium tnum">
                {fmtNumber(d.quantity)} <span className="font-normal text-ink-3">{d.unit}</span>
              </TableCell>
              <TableCell className="text-right tnum">{d.unit_price != null ? fmtMoney(d.unit_price) : <Nil />}</TableCell>
              <TableCell className="text-right font-medium tnum">{d.net_value != null ? fmtMoney(d.net_value) : <Nil />}</TableCell>
              <TableCell className="whitespace-nowrap">
                <div>{fmtDate(d.due_date)}</div>
                {!d.dispatch && <div className={cn("text-sm", late ? "font-medium text-danger" : "text-ink-3")}>{dueLabel(d.due_date)}</div>}
              </TableCell>
              <TableCell>
                {d.job_card_id ? (
                  <Link to={`/job-cards/${d.job_card_id}`} className="block hover:underline">
                    <Progress done={d.job_card_done} total={d.job_card_required} />
                  </Link>
                ) : (
                  <Nil>Not made yet</Nil>
                )}
              </TableCell>
              <TableCell>
                <Link to={`/process?stage=${d.stage}`} className="hover:underline">
                  <Pill tone={d.stage === 8 ? "success" : d.stage === 7 ? "signal" : "info"}>
                    {d.stage}. {d.stage_name}
                  </Pill>
                </Link>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1">
                  {can("jobcards.manage") ? (
                    <Button size="sm" variant={d.job_card_id ? "ghost" : "outline"} onClick={() => onJobCard(d)}>
                      <ClipboardCheck /> Job card
                    </Button>
                  ) : (
                    d.job_card_id && (
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/job-cards/${d.job_card_id}`}>
                          <ClipboardCheck /> Job card
                        </Link>
                      </Button>
                    )
                  )}
                  {can("drawings.write") && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${d.drawing_name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onClick={() => update.mutate({ id: d.drawing_id, dispatch: !d.dispatch })}>
                          {d.dispatch ? <Undo2 /> : <Truck />}
                          {d.dispatch ? "Undo dispatch" : "Mark dispatched"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onEdit(d)}>
                          <Pencil /> Edit line
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-danger focus:text-danger"
                          onClick={async () => {
                            if (await confirm({ title: `Delete ${d.drawing_name}?`, description: `Its ${d.task_total} tasks are deleted too.`, confirmLabel: "Delete line", destructive: true }))
                              del.mutate(d.drawing_id)
                          }}
                        >
                          <Trash2 /> Delete line
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
      <TableFooter>
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={2} className="text-ink-3">
            {po.drawing_count} {po.drawing_count === 1 ? "line" : "lines"}
          </TableCell>
          <TableCell className="text-right tnum">{fmtNumber(po.total_quantity)}</TableCell>
          <TableCell className="text-right text-ink-3">Total</TableCell>
          <TableCell className="text-right tnum">{priced ? fmtMoney(linesTotal) : <Nil />}</TableCell>
          <TableCell colSpan={5} />
        </TableRow>
      </TableFooter>
    </Table>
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
  const [routeLine, setRouteLine] = useState<Drawing | null>(null)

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
  const withoutCard = po.drawings.filter((d) => !d.job_card_id && !d.dispatch)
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
                    if (await confirm({ title: `Delete ${po.po_id}?`, description: "Its line items and tasks are deleted too. This cannot be undone.", confirmLabel: "Delete order", destructive: true }))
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
          {
            label: "Customer PO",
            value: po.customer_po_number ?? <Nil>Not recorded</Nil>,
            hint: po.po_date ? `Dated ${fmtDate(po.po_date)}` : po.company_name,
          },
          { label: "Deadline", value: fmtDate(po.deadline_date), hint: po.status ? "Order completed" : dueLabel(po.deadline_date), tone: overdue ? "danger" : undefined },
          {
            label: "Order value",
            value: fmtMoney(po.price),
            hint: `${fmtNumber(po.total_quantity)} units${po.payment_terms ? ` · ${po.payment_terms}` : ""}`,
          },
          {
            label: "Progress",
            value: <Progress done={po.task_done} total={po.task_total} percent={po.progress} />,
            hint: `${po.dispatched_count} of ${po.drawing_count} lines dispatched`,
          },
        ]}
      />

      {(po.delivery_terms || po.source_file) && (
        <p className="text-base text-ink-3">
          {[po.delivery_terms && `Delivery: ${po.delivery_terms}`, po.source_file && `Imported from ${po.source_file}`].filter(Boolean).join(" · ")}
        </p>
      )}

      {po.notes && (
        <p className="max-w-[75ch] rounded-lg bg-paper-2 px-4 py-3 text-base text-ink-2">
          <span className="font-medium text-foreground">Notes. </span>
          {po.notes}
        </p>
      )}

      {withoutCard.length > 0 && can("jobcards.manage") && (
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-signal/40 bg-signal-soft px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-medium text-foreground">
              Next: set the job card sequence for {withoutCard.length === po.drawings.length ? "each part" : `${withoutCard.length} more ${withoutCard.length === 1 ? "part" : "parts"}`}
            </p>
            <p className="text-sm text-ink-2">
              Click the processes in the order each part goes through them. A part appears on the Process tab at its first process as soon as its sequence is set.
            </p>
          </div>
          <Button onClick={() => setRouteLine(withoutCard[0])}>
            <ClipboardCheck /> Set sequence for {withoutCard[0].part_number || withoutCard[0].drawing_name}
          </Button>
        </div>
      )}

      <Section
        title="Line items"
        description={`${po.drawing_count} parts, ${fmtNumber(po.total_quantity)} units in all; ${openDrawings} still in production.`}
        actions={
          can("drawings.write") && (
            <Button size="sm" variant="outline" onClick={() => setDrawingDialog({ open: true, drawing: null })}>
              <Plus /> Add line
            </Button>
          )
        }
      >
        {po.drawings.length === 0 ? (
          <Empty
            title="No line items on this order"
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
          <LineItems
            po={po}
            onEdit={(d) => setDrawingDialog({ open: true, drawing: d })}
            onJobCard={(d) => setRouteLine(d)}
          />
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
      <JobCardRouteDialog
        line={routeLine}
        customerPo={po.customer_po_number}
        open={!!routeLine}
        onOpenChange={(o) => !o && setRouteLine(null)}
        onSaved={(saved) => {
          // walk through the parts that still need a sequence
          const next = withoutCard.find((d) => d.drawing_id !== saved.drawing_id)
          if (next) setTimeout(() => setRouteLine(next), 250)
        }}
      />
    </Page>
  )
}
