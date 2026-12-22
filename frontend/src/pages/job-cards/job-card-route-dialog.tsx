import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Loading } from "@/components/common"
import { toast } from "@/hooks/use-toast"
import { fmtNumber } from "@/lib/format"
import { useCreateJobCard, useJobCard, useProcesses, useUpdateJobCard } from "@/lib/queries"
import type { Drawing, JobCardOperation } from "@/lib/types"
import { cn } from "@/lib/utils"

/*
  Job card routing: all processes of the VE/QA/04 card are listed. Click them in the order the job goes
  through them: the first click is sequence 1, the next 2, and so on. Clicking a numbered one removes it
  and the rest renumber. Only machine, process and sequence are set here; everything else is filled in
  on the Process tab as the job moves through each stage.
*/

interface RouteRow {
  key: string
  process_id: number | null
  machine_name: string
  process_name: string
  stage: number | null
  existing?: JobCardOperation
}

export function JobCardRouteDialog({
  line,
  customerPo,
  open,
  onOpenChange,
  onSaved,
}: {
  line: Drawing | null
  customerPo?: string | null
  open: boolean
  onOpenChange: (o: boolean) => void
  /** called after the sequence is saved, e.g. to open the next part */
  onSaved?: (line: Drawing) => void
}) {
  const { data: processes = [], isLoading: loadingProcesses } = useProcesses()
  const card = useJobCard(open ? (line?.job_card_id ?? undefined) : undefined)
  const create = useCreateJobCard()
  const update = useUpdateJobCard()
  const [order, setOrder] = useState<string[]>([])

  const rows: RouteRow[] = useMemo(() => {
    if (card.data)
      return card.data.operations.map((o, i) => ({
        key: `op-${o.operation_id ?? i}`,
        process_id: o.process_id,
        machine_name: o.machine_name,
        process_name: o.process_name,
        stage: o.stage,
        existing: o,
      }))
    return processes.map((p) => ({ key: `p-${p.process_id}`, process_id: p.process_id, machine_name: p.machine_name, process_name: p.process_name, stage: p.stage }))
  }, [card.data, processes])

  // start from the card's current sequence
  useEffect(() => {
    if (!open) return
    if (!card.data) return setOrder([])
    const picked = rows
      .filter((r) => r.existing && (r.existing.required || r.existing.done || r.existing.sequence_no != null))
      .sort((a, b) => (a.existing!.sequence_no ?? 999) - (b.existing!.sequence_no ?? 999) || (a.existing!.sr_no ?? 0) - (b.existing!.sr_no ?? 0))
    setOrder(picked.map((r) => r.key))
  }, [open, card.data, rows])

  const seq = (key: string) => order.indexOf(key) + 1
  const toggle = (r: RouteRow) => {
    if (r.existing?.done) return toast({ title: `${r.process_name} is already done`, description: "Done rows stay on the job's route." })
    setOrder((cur) => (cur.includes(r.key) ? cur.filter((k) => k !== r.key) : [...cur, r.key]))
  }

  const save = async () => {
    if (!line) return
    if (!order.length) return toast({ title: "Click the processes this job goes through", description: "The first one you click is sequence 1.", variant: "destructive" })
    const ops = rows.map((r) => {
      const n = seq(r.key)
      const e = r.existing
      return {
        process_id: r.process_id,
        machine_name: r.machine_name,
        process_name: r.process_name,
        stage: r.stage,
        sequence_no: n || null,
        required: n > 0,
        done: !!e?.done,
        operator_id: e?.operator_id ?? null,
        operator_name: e?.operator_name ?? null,
        work_date: e?.work_date ?? null,
        required_dimension: e?.required_dimension ?? null,
        observation: e?.observation ?? null,
        qty_inspected: e?.qty_inspected ?? null,
        qty_accepted: e?.qty_accepted ?? null,
        qty_rework: e?.qty_rework ?? null,
        qty_rejected: e?.qty_rejected ?? null,
        remarks: e?.remarks ?? null,
      }
    })
    try {
      if (card.data) await update.mutateAsync({ id: card.data.job_card_id, operations: ops })
      else
        await create.mutateAsync({
          drawing_number: line.part_number || line.drawing_name,
          part_name: line.drawing_name,
          customer_name: line.company_name,
          company_id: line.company_id,
          po_id: line.po_id,
          drawing_id: line.drawing_id,
          po_number: customerPo || line.po_id,
          quantity: line.quantity,
          operations: ops,
        })
      onOpenChange(false)
      onSaved?.(line)
    } catch {
      // shown by the mutation
    }
  }

  const busy = create.isPending || update.isPending
  const sheet1 = rows.slice(0, 15)
  const sheet2 = rows.slice(15)
  const route = order.map((k) => rows.find((r) => r.key === k)).filter(Boolean) as RouteRow[]

  const Cell = ({ r, sr }: { r: RouteRow; sr: number }) => {
    const n = seq(r.key)
    return (
      <button
        type="button"
        onClick={() => toggle(r)}
        aria-pressed={n > 0}
        className={cn(
          "flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors duration-micro",
          n > 0 ? "border-foreground bg-paper-3" : "border-rule hover:bg-paper-2",
          r.existing?.done && "cursor-default",
        )}
      >
        <span className="w-6 shrink-0 text-sm text-ink-3 tnum">{sr}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{r.process_name}</span>
          <span className="block truncate text-sm text-ink-3">{r.machine_name}</span>
        </span>
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tnum",
            n > 0 ? "bg-foreground text-paper" : "border border-dashed border-input/60 text-transparent",
          )}
          aria-label={n > 0 ? `Sequence ${n}` : "Not in the route"}
        >
          {n || "·"}
        </span>
      </button>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            Job card <span className="tnum">{line ? line.part_number || line.drawing_name : ""}</span>
          </DialogTitle>
          <DialogDescription>
            {line && `${line.drawing_name} · ${line.po_id} · ${fmtNumber(line.quantity)} ${line.unit}. `}
            Click the processes in the order this job goes through them: the first click is sequence 1, the next 2, and so on. Click again to remove.
          </DialogDescription>
        </DialogHeader>

        {loadingProcesses || card.isLoading ? (
          <Loading rows={6} />
        ) : (
          <div className="space-y-4">
            <div className="flex min-h-[2.25rem] flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-paper-2 px-3 py-2 text-base">
              <span className="text-sm font-medium text-ink-3">Route</span>
              {route.length === 0 ? (
                <span className="text-ink-3">Nothing picked yet</span>
              ) : (
                route.map((r, i) => (
                  <span key={r.key} className="whitespace-nowrap">
                    {i > 0 && <span className="mr-2 text-ink-3">›</span>}
                    <span className="font-semibold tnum">{i + 1}</span> {r.process_name}
                    <span className="text-ink-3"> ({r.machine_name})</span>
                  </span>
                ))
              )}
              {route.length > 0 && (
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setOrder((cur) => cur.filter((k) => rows.find((r) => r.key === k)?.existing?.done))}>
                  <RotateCcw /> Clear
                </Button>
              )}
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-1.5">
                <h3 className="text-sm font-medium text-ink-3">Sheet 1 · Inprocess 1</h3>
                {sheet1.map((r, i) => (
                  <Cell key={r.key} r={r} sr={i + 1} />
                ))}
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-medium text-ink-3">Sheet 2 · Inprocess 2</h3>
                {sheet2.map((r, i) => (
                  <Cell key={r.key} r={r} sr={i + 16} />
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="items-center gap-2 sm:justify-between">
          {card.data ? (
            <Link to={`/job-cards/${card.data.job_card_id}`} className="text-base text-ink-3 underline underline-offset-2 hover:text-foreground">
              Open the full job card
            </Link>
          ) : (
            <span className="text-sm text-ink-3">Creates the job card for this line. Dimensions and inspection are filled in on the Process tab.</span>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              {card.data ? "Save sequence" : `Create job card (${route.length})`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
