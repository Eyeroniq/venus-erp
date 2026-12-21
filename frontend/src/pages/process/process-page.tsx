import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowRight, History, MoreHorizontal, RotateCcw, SkipForward } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Field, Loading, Nil, Page, PageHeader } from "@/components/common"
import { DataTable } from "@/components/data-table"
import { FormDialog } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth"
import { daysUntil, dueLabel, fmtDate, fmtDateTime, fmtNumber } from "@/lib/format"
import { useDrawings, useMoveStage, usePurchaseOrders, useStageHistory } from "@/lib/queries"
import { SURFACE_TREATMENTS, type Drawing } from "@/lib/types"
import { cn } from "@/lib/utils"

export const STAGES: { n: number; name: string; short: string; hint: string }[] = [
  { n: 1, name: "Cutting", short: "Cutting", hint: "Check the raw material and cut it to size." },
  { n: 2, name: "Machining", short: "Machining", hint: "Machine the part and decide where it goes next." },
  { n: 3, name: "VMC / Drilling / CNC", short: "VMC · Drill · CNC", hint: "Give the job to VMC, drilling or CNC." },
  { n: 4, name: "Grinding", short: "Grinding", hint: "Surface grinding, cylindrical grinding, or both." },
  { n: 5, name: "Engraving", short: "Engraving", hint: "Identification marking." },
  { n: 6, name: "Surface treatment", short: "Surface treatment", hint: "Plating, anodising, painting and the like." },
  { n: 7, name: "Quality check and dispatch", short: "QC and dispatch", hint: "Inspect, then dispatch to the customer." },
  { n: 8, name: "Done", short: "Done", hint: "Dispatched jobs." },
]
const stageName = (n: number) => STAGES[n - 1]?.name ?? String(n)

// ------------------------------------------------------------------ small controls
function Choice<T extends string>({ value, options, onChange, multi }: { value: T | T[]; options: readonly T[]; onChange: (v: T | T[]) => void; multi?: boolean }) {
  const isOn = (o: T) => (multi ? (value as T[]).includes(o) : value === o)
  return (
    <div className="flex flex-wrap gap-2" role={multi ? "group" : "radiogroup"}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role={multi ? "checkbox" : "radio"}
          aria-checked={isOn(o)}
          onClick={() => {
            if (!multi) return onChange(o)
            const v = value as T[]
            onChange(v.includes(o) ? v.filter((x) => x !== o) : [...v, o])
          }}
          className={cn(
            "h-8 rounded-md border px-3 text-base transition-colors duration-micro",
            isOn(o) ? "border-foreground bg-foreground text-paper" : "border-input/60 hover:bg-paper-3",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

function summary(d: Drawing): string {
  const prev = d.stage_details[String(d.stage - 1)] as Record<string, unknown> | undefined
  if (!prev) return ""
  if (prev.skipped) return `${stageName(d.stage - 1)} skipped`
  const bits = Object.entries(prev)
    .filter(([k, v]) => !["by", "at", "raw_material_checked", "done"].includes(k) && v !== "" && v != null)
    .map(([, v]) => (Array.isArray(v) ? v.join(" + ") : String(v)))
  return bits.join(" · ")
}

// ------------------------------------------------------------------ stage dialog
type Form = Record<string, string | boolean | string[]>

const DEFAULTS: Record<number, Form> = {
  1: { raw_material_checked: false, material: "", cut_size: "", note: "" },
  2: { machine: "", note: "" },
  3: { machines: [], note: "" },
  4: { grinding: "", note: "" },
  5: { marking: "", note: "" },
  6: { treatment: "", other: "", note: "" },
  7: { qc_result: "", qty_inspected: "", qty_accepted: "", challan: "", note: "" },
  8: { note: "" },
}

function StageDialog({ job, onClose }: { job: Drawing | null; onClose: () => void }) {
  const move = useMoveStage()
  const [f, setF] = useState<Form>({})
  const [next, setNext] = useState(2)
  const s = job?.stage ?? 1
  useEffect(() => {
    if (!job) return
    setF(job.stage === 7 ? { ...DEFAULTS[7], qty_inspected: String(job.quantity), qty_accepted: String(job.quantity) } : { ...DEFAULTS[job.stage] })
    setNext(job.stage === 7 ? 8 : Math.min(job.stage + 1, 8))
  }, [job])
  const set = (k: string) => (v: string | boolean | string[]) => setF({ ...f, [k]: v })
  const text = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  const submit = () => {
    if (!job) return
    const fail = (m: string) => toast({ title: "Not moved yet", description: m, variant: "destructive" })
    if (s === 1 && !f.raw_material_checked) return fail("Tick that the raw material was checked.")
    if (s === 3 && !(f.machines as string[]).length) return fail("Choose VMC, drilling or CNC, or skip this stage.")
    if (s === 4 && !f.grinding) return fail("Choose surface, cylindrical or both, or skip this stage.")
    if (s === 6 && !f.treatment) return fail("Choose the surface treatment, or skip this stage.")
    if (s === 7 && !f.qc_result) return fail("Record the quality check result.")
    const passed = f.qc_result === "Pass" || f.qc_result === "Accepted with deviation"
    const to = s === 7 ? (passed ? 8 : next) : next
    const { note, ...rest } = f
    const details = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== "" && !(Array.isArray(v) && !v.length)))
    move.mutate({ id: job.drawing_id, to_stage: to, details, note: (note as string) || null }, { onSuccess: onClose })
  }

  // where the job can go next from this stage
  const targets = s === 7 ? [1, 2, 3, 4, 5, 6] : STAGES.filter((x) => x.n > s && x.n <= 7).map((x) => x.n)
  const failedQc = s === 7 && (f.qc_result === "Rework" || f.qc_result === "Rejected")

  return (
    <FormDialog
      open={!!job}
      onOpenChange={(o) => !o && onClose()}
      title={job ? `${s}. ${stageName(s)}: ${job.drawing_name}` : ""}
      description={job ? `${job.part_number ? job.part_number + " · " : ""}${job.po_id} · ${job.company_name} · ${fmtNumber(job.quantity)} ${job.unit}` : undefined}
      submitLabel={s === 7 && !failedQc ? "Pass and dispatch" : `Send to ${next}. ${stageName(next)}`}
      busy={move.isPending}
      wide
      onSubmit={submit}
    >
      {s === 1 && (
        <>
          <label className="flex items-start gap-3 rounded-lg bg-paper-2 p-3">
            <Checkbox checked={!!f.raw_material_checked} onCheckedChange={(c) => set("raw_material_checked")(!!c)} className="mt-0.5" />
            <span>
              <span className="block text-base font-medium">Raw material checked</span>
              <span className="block text-sm text-ink-3">Grade, size and quantity match the drawing and the order.</span>
            </span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Material / grade" htmlFor="st-mat">
              <Input id="st-mat" value={f.material as string} onChange={text("material")} placeholder="EN8 round bar 40 mm" />
            </Field>
            <Field label="Cut size" htmlFor="st-cut">
              <Input id="st-cut" value={f.cut_size as string} onChange={text("cut_size")} placeholder="105 x 50 x 20" />
            </Field>
          </div>
        </>
      )}
      {s === 2 && (
        <Field label="Machined on" htmlFor="st-mach">
          <Input id="st-mach" value={f.machine as string} onChange={text("machine")} placeholder="Lathe, milling, DRO" />
        </Field>
      )}
      {s === 3 && (
        <Field label="Give the job to" required>
          <Choice multi value={f.machines as string[]} options={["VMC", "Drilling", "CNC"] as const} onChange={(v) => set("machines")(v as string[])} />
        </Field>
      )}
      {s === 4 && (
        <Field label="Grinding" required>
          <Choice value={f.grinding as string} options={["Surface grinding", "Cylindrical grinding", "Both"] as const} onChange={(v) => set("grinding")(v as string)} />
        </Field>
      )}
      {s === 5 && (
        <Field label="Marking / identification" htmlFor="st-mark">
          <Input id="st-mark" value={f.marking as string} onChange={text("marking")} placeholder="Part number and batch" />
        </Field>
      )}
      {s === 6 && (
        <>
          <Field label="Treatment" required>
            <Choice value={f.treatment as string} options={[...SURFACE_TREATMENTS, "Other"] as const} onChange={(v) => set("treatment")(v as string)} />
          </Field>
          {f.treatment === "Other" && (
            <Field label="Specify" htmlFor="st-other">
              <Input id="st-other" value={f.other as string} onChange={text("other")} />
            </Field>
          )}
        </>
      )}
      {s === 7 && (
        <>
          <Field label="Quality check result" required>
            <Choice value={f.qc_result as string} options={["Pass", "Accepted with deviation", "Rework", "Rejected"] as const} onChange={(v) => set("qc_result")(v as string)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Qty inspected" htmlFor="st-qi">
              <Input id="st-qi" type="number" inputMode="decimal" min="0" value={f.qty_inspected as string} onChange={text("qty_inspected")} />
            </Field>
            <Field label="Qty accepted" htmlFor="st-qa">
              <Input id="st-qa" type="number" inputMode="decimal" min="0" value={f.qty_accepted as string} onChange={text("qty_accepted")} />
            </Field>
            <Field label="Dispatch challan / invoice" htmlFor="st-ch">
              <Input id="st-ch" value={f.challan as string} onChange={text("challan")} />
            </Field>
          </div>
        </>
      )}
      {(s < 7 || failedQc) && (
        <Field label={failedQc ? "Send back for rework to" : "Send next to"} hint={s === 2 ? "Decide where the job goes after machining." : undefined}>
          <div className="flex flex-wrap gap-2">
            {targets.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={next === t}
                onClick={() => setNext(t)}
                className={cn(
                  "h-8 rounded-md border px-3 text-base transition-colors duration-micro",
                  next === t ? "border-foreground bg-foreground text-paper" : "border-input/60 hover:bg-paper-3",
                )}
              >
                {t}. {STAGES[t - 1].short}
              </button>
            ))}
          </div>
        </Field>
      )}
      <Field label="Note" htmlFor="st-note">
        <Textarea id="st-note" value={(f.note as string) ?? ""} onChange={text("note")} rows={2} />
      </Field>
    </FormDialog>
  )
}

function HistoryDialog({ job, onClose }: { job: Drawing | null; onClose: () => void }) {
  const h = useStageHistory(job?.drawing_id)
  return (
    <FormDialog open={!!job} onOpenChange={(o) => !o && onClose()} title={`History: ${job?.drawing_name ?? ""}`} submitLabel="Close" onSubmit={onClose}>
      {h.isLoading ? (
        <Loading rows={4} />
      ) : !h.data?.length ? (
        <p className="text-base text-ink-3">Still in its first stage; nothing recorded yet.</p>
      ) : (
        <ol className="space-y-3 border-l border-rule pl-4">
          {h.data.map((e) => (
            <li key={e.history_id}>
              <div className="text-base font-medium">
                {e.from_stage}. {e.from_name} → {e.to_stage}. {e.to_name}
                {e.details.skipped ? <span className="font-normal text-ink-3"> (skipped)</span> : null}
              </div>
              <div className="text-sm text-ink-3">
                {fmtDateTime(e.created_at)}
                {e.user_name && ` · ${e.user_name}`}
              </div>
              {Object.entries(e.details).filter(([k]) => k !== "skipped").length > 0 && (
                <div className="text-sm text-ink-2">
                  {Object.entries(e.details)
                    .filter(([k]) => k !== "skipped")
                    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
                    .join(" · ")}
                </div>
              )}
              {e.note && <div className="text-sm text-ink-2">{e.note}</div>}
            </li>
          ))}
        </ol>
      )}
    </FormDialog>
  )
}

// ------------------------------------------------------------------ page
export default function ProcessPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const stage = Number(params.get("stage") ?? 1)
  const q = useDrawings()
  const { data: orders = [] } = usePurchaseOrders()
  const move = useMoveStage()
  const [working, setWorking] = useState<Drawing | null>(null)
  const [history, setHistory] = useState<Drawing | null>(null)

  const counts = useMemo(() => {
    const c: Record<number, number> = {}
    for (const d of q.data ?? []) c[d.stage] = (c[d.stage] ?? 0) + 1
    return c
  }, [q.data])
  const customerPo = (poId: string) => orders.find((o) => o.po_id === poId)?.customer_po_number
  const canMove = (s: number) => can("drawings.write") || (s === 7 && can("tasks.inspect"))

  return (
    <Page>
      <PageHeader
        title="Process"
        description="Every line of every purchase order moves through these stages. New orders start at 1. Cutting."
      />
      <Tabs value={String(stage)} onValueChange={(t) => setParams({ stage: t }, { replace: true })}>
        <TabsList>
          {STAGES.map((s) => (
            <TabsTrigger key={s.n} value={String(s.n)}>
              <span className="tnum text-ink-3">{s.n}</span> {s.short}
              {!!counts[s.n] && <span className={cn("rounded-full px-1.5 text-sm tnum", s.n === 8 ? "bg-success-soft text-success" : "bg-paper-3 text-ink-2")}>{counts[s.n]}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        {STAGES.map((s) => (
          <TabsContent key={s.n} value={String(s.n)} className="space-y-3">
            <p className="text-base text-ink-3">
              <span className="font-medium text-foreground">
                {s.n}. {s.name}.
              </span>{" "}
              {s.hint}
            </p>
            <DataTable
              rows={q.data?.filter((d) => d.stage === s.n)}
              isLoading={q.isLoading}
              error={q.error}
              onRetry={() => q.refetch()}
              rowKey={(d) => d.drawing_id}
              searchText={(d) => `${d.drawing_name} ${d.part_number ?? ""} ${d.drawing_id} ${d.po_id} ${d.company_name} ${customerPo(d.po_id) ?? ""}`}
              searchPlaceholder="Filter by part, order or customer"
              searchParam="q"
              empty={{
                title: s.n === 8 ? "No finished jobs yet" : `Nothing at ${s.name.toLowerCase()}`,
                description: s.n === 1 ? "Lines of new purchase orders land here." : "Jobs show up here when they are sent from the stage before.",
              }}
              columns={[
                {
                  header: "Job",
                  cell: (d) => (
                    <div className="min-w-[160px]">
                      <div className="font-medium">{d.drawing_name}</div>
                      <div className="text-sm text-ink-3 tnum">{[d.part_number, d.drawing_id].filter(Boolean).join(" · ")}</div>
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
                      {customerPo(d.po_id) && <span className="text-sm text-ink-3 tnum"> · PO {customerPo(d.po_id)}</span>}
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
                  header: "Due",
                  cell: (d) => (
                    <div className="whitespace-nowrap">
                      <div>{fmtDate(d.due_date)}</div>
                      {s.n < 8 && <div className={cn("text-sm", daysUntil(d.due_date) < 0 ? "font-medium text-danger" : "text-ink-3")}>{dueLabel(d.due_date)}</div>}
                    </div>
                  ),
                },
                {
                  header: s.n === 1 ? "Received" : "From last stage",
                  cell: (d) => (
                    <div className="max-w-[260px] text-sm">
                      <div className="truncate text-ink-2">{summary(d) || <Nil>Nothing recorded</Nil>}</div>
                      <div className="text-ink-3">Here since {fmtDateTime(d.stage_updated_at)}</div>
                    </div>
                  ),
                },
                {
                  header: <span className="sr-only">Actions</span>,
                  className: "text-right",
                  cell: (d) => (
                    <div className="flex items-center justify-end gap-1">
                      {s.n < 8 && canMove(s.n) && (
                        <Button size="sm" variant="outline" onClick={() => setWorking(d)}>
                          {s.n === 7 ? "Check" : "Complete"} <ArrowRight />
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon-sm" variant="ghost" aria-label={`More for ${d.drawing_name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem onClick={() => setHistory(d)}>
                            <History /> Stage history
                          </DropdownMenuItem>
                          {can("drawings.write") && s.n >= 3 && s.n <= 6 && (
                            <DropdownMenuItem onClick={() => move.mutate({ id: d.drawing_id, to_stage: s.n + 1, skipped: true })}>
                              <SkipForward /> Skip {s.short.toLowerCase()}
                            </DropdownMenuItem>
                          )}
                          {can("drawings.write") && s.n > 1 && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => move.mutate({ id: d.drawing_id, to_stage: s.n - 1, note: "Moved back" })}>
                                <RotateCcw /> {s.n === 8 ? "Reopen (back to QC)" : `Back to ${stageName(s.n - 1).toLowerCase()}`}
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ),
                },
              ]}
            />
          </TabsContent>
        ))}
      </Tabs>
      <StageDialog job={working} onClose={() => setWorking(null)} />
      <HistoryDialog job={history} onClose={() => setHistory(null)} />
    </Page>
  )
}
