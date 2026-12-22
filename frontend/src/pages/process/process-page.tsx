import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowRight, History, MoreHorizontal, Plus, RotateCcw } from "lucide-react"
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
import { Field, Loading, Nil, Page, PageHeader, Progress } from "@/components/common"
import { DataTable } from "@/components/data-table"
import { FormDialog } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth"
import { daysUntil, dueLabel, fmtDate, fmtDateTime, fmtNumber, isoDate } from "@/lib/format"
import { useCompleteStep, useDrawings, useProcesses, useJobCard, useJobCardProgress, useMoveStage, usePurchaseOrders, useStageHistory, type JobCardProgress } from "@/lib/queries"
import { SURFACE_TREATMENTS, type Drawing, type JobCard, type JobCardOperation } from "@/lib/types"
import { cn } from "@/lib/utils"
import { JobCardRouteDialog } from "@/pages/job-cards/job-card-route-dialog"

export const STAGES: { n: number; name: string; short: string; hint: string }[] = [
  { n: 1, name: "Cutting", short: "Cutting", hint: "Check the raw material and cut it to size. Jobs follow the process sequence on their job card." },
  { n: 2, name: "Machining", short: "Machining", hint: "Machine the part and decide where it goes next." },
  { n: 3, name: "VMC / Drilling / CNC", short: "VMC · Drill · CNC", hint: "Give the job to VMC, drilling or CNC." },
  { n: 4, name: "Grinding", short: "Grinding", hint: "Surface grinding, cylindrical grinding, or both." },
  { n: 5, name: "Engraving", short: "Engraving", hint: "Identification marking." },
  { n: 6, name: "Surface treatment", short: "Surface treatment", hint: "Plating, anodising, painting and the like." },
  { n: 7, name: "Quality check and dispatch", short: "QC and dispatch", hint: "Inspect, then dispatch to the customer." },
  { n: 8, name: "Done", short: "Done", hint: "Dispatched jobs." },
]
const stageName = (n: number) => STAGES[n - 1]?.name ?? String(n)
/** the job is known by its drawing number */
export const jobName = (d: Pick<Drawing, "part_number" | "drawing_name">) => d.part_number || d.drawing_name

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

interface RowEdit {
  operator_name: string
  work_date: string
  required_dimension: string
  observation: string
  qty_inspected: string
  qty_accepted: string
  qty_rework: string
  qty_rejected: string
  remarks: string
  required: boolean
  done: boolean
}
const str = (v: number | string | null | undefined) => (v == null ? "" : String(v))
const nn = (v: string) => (v.trim() === "" ? null : Number(v))
const tn = (v: string) => (v.trim() === "" ? null : v.trim())

function JobCardRows({
  card,
  stage,
  edits,
  setEdits,
  canEdit,
}: {
  card: JobCard
  stage: number
  edits: Record<number, RowEdit>
  setEdits: React.Dispatch<React.SetStateAction<Record<number, RowEdit>>>
  canEdit: (o: JobCardOperation) => boolean
}) {
  const [showAll, setShowAll] = useState(false)
  const rows = card.operations.filter((o) => o.stage === stage && (showAll || o.required || o.done))
  const others = card.operations.filter((o) => o.stage === stage && !o.required && !o.done).length
  const upd = (id: number, patch: Partial<RowEdit>) => setEdits((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } }))
  return (
    <section className="space-y-2 rounded-lg border border-rule p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold">
          Job card{" "}
          <Link to={`/job-cards/${card.job_card_id}`} className="tnum underline underline-offset-2" target="_blank">
            {card.drawing_number}
          </Link>
          <span className="font-normal text-ink-3"> · rows for this stage</span>
        </h3>
        {others > 0 && (
          <button type="button" className="text-sm text-ink-3 underline underline-offset-2 hover:text-foreground" onClick={() => setShowAll(!showAll)}>
            {showAll ? "Only rows this job needs" : `Show ${others} other rows of this stage`}
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-3">The job card has no rows for this stage. Tick them as needed on the job card if this job goes through it.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="text-left text-ink-3">
              <tr>
                <th className="py-1 pr-2 font-medium">Sr.</th>
                <th className="py-1 pr-2 font-medium">Machine / process</th>
                <th className="py-1 pr-2 font-medium">Operator</th>
                <th className="py-1 pr-2 font-medium">Date</th>
                <th className="py-1 pr-2 font-medium">Required dim.</th>
                <th className="py-1 pr-2 font-medium">Observation</th>
                <th className="py-1 pr-2 font-medium">Insp.</th>
                <th className="py-1 pr-2 font-medium">Acc.</th>
                <th className="py-1 pr-2 font-medium">Rew.</th>
                <th className="py-1 pr-2 font-medium">Rej.</th>
                <th className="py-1 pr-2 font-medium">Remarks</th>
                <th className="py-1 font-medium">Done</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const e = edits[o.operation_id!]
                if (!e) return null
                const ro = !canEdit(o)
                const inp = (k: keyof RowEdit, w: string, type = "text") => (
                  <Input
                    aria-label={`${o.process_name} ${k.replace("_", " ")}`}
                    type={type}
                    inputMode={type === "number" ? "decimal" : undefined}
                    disabled={ro}
                    value={e[k] as string}
                    onChange={(ev) => upd(o.operation_id!, { [k]: ev.target.value })}
                    className={cn("h-8 px-2", w)}
                  />
                )
                return (
                  <tr key={o.operation_id} className={cn("border-t border-rule", !e.required && "opacity-70")}>
                    <td className="py-1.5 pr-2 tnum text-ink-3">{o.sr_no}</td>
                    <td className="py-1.5 pr-2">
                      <div className="font-medium">{o.process_name}</div>
                      <div className="text-ink-3">{o.machine_name}</div>
                    </td>
                    <td className="py-1.5 pr-2">{inp("operator_name", "w-32")}</td>
                    <td className="py-1.5 pr-2">{inp("work_date", "w-36", "date")}</td>
                    <td className="py-1.5 pr-2">{inp("required_dimension", "w-28")}</td>
                    <td className="py-1.5 pr-2">{inp("observation", "w-28")}</td>
                    <td className="py-1.5 pr-2">{inp("qty_inspected", "w-16", "number")}</td>
                    <td className="py-1.5 pr-2">{inp("qty_accepted", "w-16", "number")}</td>
                    <td className="py-1.5 pr-2">{inp("qty_rework", "w-16", "number")}</td>
                    <td className="py-1.5 pr-2">{inp("qty_rejected", "w-16", "number")}</td>
                    <td className="py-1.5 pr-2">{inp("remarks", "w-28")}</td>
                    <td className="py-1.5">
                      <Checkbox aria-label={`${o.process_name} done`} disabled={ro} checked={e.done} onCheckedChange={(c) => upd(o.operation_id!, { done: !!c, required: c ? true : e.required })} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function StageDialog({ job, onClose }: { job: Drawing | null; onClose: () => void }) {
  const move = useMoveStage()
  const progress = useJobCardProgress()
  const { user, can } = useAuth()
  const [f, setF] = useState<Form>({})
  const [next, setNext] = useState(2)
  const s = job?.stage ?? 1
  const canMove = can("drawings.write") || (s === 7 && can("tasks.inspect"))
  const card = useJobCard(job?.job_card_id ?? undefined)
  const [edits, setEdits] = useState<Record<number, RowEdit>>({})
  const [sign, setSign] = useState({ inspected_by: "", approved_by: "", machine_down_time: "" })
  const me = user?.full_name ?? user?.username ?? ""
  const canEdit = (o: JobCardOperation) => canMove || (o.process_id != null && !!user?.process_ids.includes(o.process_id))
  useEffect(() => {
    if (!job || !card.data) return
    const today = isoDate(new Date())
    const next: Record<number, RowEdit> = {}
    for (const o of card.data.operations.filter((x) => x.stage === job.stage)) {
      next[o.operation_id!] = {
        operator_name: o.operator_name ?? (o.required ? me : ""),
        work_date: o.work_date ?? (o.required ? today : ""),
        required_dimension: o.required_dimension ?? "",
        observation: o.observation ?? "",
        qty_inspected: str(o.qty_inspected ?? (o.required ? job.quantity : null)),
        qty_accepted: str(o.qty_accepted ?? (o.required ? job.quantity : null)),
        qty_rework: str(o.qty_rework),
        qty_rejected: str(o.qty_rejected),
        remarks: o.remarks ?? "",
        required: o.required,
        done: o.done,
      }
    }
    setEdits(next)
    setSign({ inspected_by: card.data.inspected_by ?? "", approved_by: card.data.approved_by ?? "", machine_down_time: card.data.machine_down_time ?? "" })
  }, [job, card.data]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!job) return
    setF(job.stage === 7 ? { ...DEFAULTS[7], qty_inspected: String(job.quantity), qty_accepted: String(job.quantity) } : { ...DEFAULTS[job.stage] })
    setNext(job.stage === 7 ? 8 : Math.min(job.stage + 1, 8))
  }, [job])
  const set = (k: string) => (v: string | boolean | string[]) => setF({ ...f, [k]: v })
  const text = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  const saveCard = async () => {
    if (!card.data) return
    const ops = card.data.operations
      .filter((o) => o.stage === s && edits[o.operation_id!] && canEdit(o))
      .filter((o) => edits[o.operation_id!].required || edits[o.operation_id!].done || o.required)
      .map((o) => {
        const e = edits[o.operation_id!]
        return {
          operation_id: o.operation_id!,
          operator_name: tn(e.operator_name),
          work_date: e.work_date || null,
          required_dimension: tn(e.required_dimension),
          observation: tn(e.observation),
          qty_inspected: nn(e.qty_inspected),
          qty_accepted: nn(e.qty_accepted),
          qty_rework: nn(e.qty_rework),
          qty_rejected: nn(e.qty_rejected),
          remarks: tn(e.remarks),
          required: e.required || e.done,
          done: e.done,
        }
      })
    const header: JobCardProgress = {}
    if (canMove && s === 6 && f.treatment) {
      if ((SURFACE_TREATMENTS as readonly string[]).includes(f.treatment as string)) header.surface_treatments = [f.treatment as string]
      else header.surface_treatment_other = (f.other as string) || null
    }
    if (canMove && s === 7) Object.assign(header, { inspected_by: tn(sign.inspected_by), approved_by: tn(sign.approved_by), machine_down_time: tn(sign.machine_down_time) })
    if (ops.length || Object.keys(header).length) await progress.mutateAsync({ id: card.data.job_card_id, operations: ops, ...header })
  }

  const submit = async () => {
    if (!job) return
    const fail = (m: string) => toast({ title: "Not moved yet", description: m, variant: "destructive" })
    if (!canMove) {
      try {
        await saveCard()
        toast({ title: "Job card updated" })
        onClose()
      } catch {
        // shown by the mutation
      }
      return
    }
    if (s === 1 && !job.job_card_id) return fail("Create the job card for this job first.")
    const openRows = (card.data?.operations ?? []).filter((o) => o.stage === s && (edits[o.operation_id!]?.required ?? o.required) && !edits[o.operation_id!]?.done)
    if (openRows.length) return fail(`Tick the job card rows done first: ${openRows.map((o) => `${o.sr_no}. ${o.process_name}`).join(", ")}.`)
    if (s === 1 && !f.raw_material_checked) return fail("Tick that the raw material was checked.")
    if (s === 3 && !(f.machines as string[]).length) return fail("Choose VMC, drilling or CNC, or skip this stage.")
    if (s === 4 && !f.grinding) return fail("Choose surface, cylindrical or both, or skip this stage.")
    if (s === 6 && !f.treatment) return fail("Choose the surface treatment, or skip this stage.")
    if (s === 7 && !f.qc_result) return fail("Record the quality check result.")
    const passed = f.qc_result === "Pass" || f.qc_result === "Accepted with deviation"
    const to = s === 7 ? (passed ? 8 : next) : next
    const { note, ...rest } = f
    const details = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== "" && !(Array.isArray(v) && !v.length)))
    try {
      await saveCard()
      await move.mutateAsync({ id: job.drawing_id, to_stage: to, details, note: (note as string) || null })
      onClose()
    } catch {
      // shown by the mutation
    }
  }

  // where the job can go next from this stage
  const targets = s === 7 ? [1, 2, 3, 4, 5, 6] : STAGES.filter((x) => x.n > s && x.n <= 7).map((x) => x.n)
  const failedQc = s === 7 && (f.qc_result === "Rework" || f.qc_result === "Rejected")

  return (
    <FormDialog
      open={!!job}
      onOpenChange={(o) => !o && onClose()}
      title={job ? `${s}. ${stageName(s)}: ${jobName(job)}` : ""}
      description={job ? `${job.drawing_name} · ${job.po_id} · ${job.company_name} · ${fmtNumber(job.quantity)} ${job.unit}` : undefined}
      submitLabel={!canMove ? "Save job card rows" : s === 7 && !failedQc ? "Pass and dispatch" : `Send to ${next}. ${stageName(next)}`}
      busy={move.isPending || progress.isPending}
      xl
      onSubmit={submit}
    >
      {job && !job.job_card_id ? (
        <div className="rounded-lg bg-warning-soft px-4 py-3 text-base text-warning">
          <p className="font-medium">This job has no job card yet.</p>
          <p className="text-sm">
            Create it first by clicking the processes in the order the job goes through them. The job can leave cutting once it has one.
          </p>
          <p className="mt-1 text-sm">Use Create in the Job card column, or Job card on the order page.</p>
        </div>
      ) : card.isLoading ? (
        <Loading rows={3} />
      ) : (
        card.data && <JobCardRows card={card.data} stage={s} edits={edits} setEdits={setEdits} canEdit={canEdit} />
      )}
      {canMove && (
      <>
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
      {s === 7 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Inspected by" htmlFor="st-insp">
            <Input id="st-insp" value={sign.inspected_by} onChange={(e) => setSign({ ...sign, inspected_by: e.target.value })} placeholder={me} />
          </Field>
          <Field label="Approved by" htmlFor="st-appr">
            <Input id="st-appr" value={sign.approved_by} onChange={(e) => setSign({ ...sign, approved_by: e.target.value })} />
          </Field>
          <Field label="Machine down time" htmlFor="st-down">
            <Input id="st-down" value={sign.machine_down_time} onChange={(e) => setSign({ ...sign, machine_down_time: e.target.value })} />
          </Field>
        </div>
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
      </>
      )}
    </FormDialog>
  )
}

/** Complete the job's current job-card step: fills that one row and moves the job on in its sequence. */
function StepDialog({ job, onClose }: { job: Drawing | null; onClose: () => void }) {
  const done = useCompleteStep()
  const { user } = useAuth()
  const step = job?.current_step
  const isSurface = step?.process_name.toLowerCase() === "surface treatment"
  const me = user?.full_name ?? user?.username ?? ""
  const blank = { operator_name: "", work_date: "", required_dimension: "", observation: "", qty_inspected: "", qty_accepted: "", qty_rework: "", qty_rejected: "", remarks: "", note: "" }
  const [f, setF] = useState(blank)
  const [raw, setRaw] = useState(false)
  const [treatments, setTreatments] = useState<string[]>([])
  useEffect(() => {
    if (!job || !step) return
    setF({
      ...blank,
      operator_name: me,
      work_date: isoDate(new Date()),
      required_dimension: step.required_dimension ?? "",
      qty_inspected: String(job.quantity),
      qty_accepted: String(job.quantity),
    })
    setRaw(false)
    setTreatments([])
  }, [job]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  const n = (v: string) => (v.trim() === "" ? null : Number(v))
  const t = (v: string) => (v.trim() === "" ? null : v.trim())

  const submit = () => {
    if (!job || !step) return
    if (step.stage === 1 && !raw) return toast({ title: "Tick that the raw material was checked", variant: "destructive" })
    const qi = n(f.qty_inspected) ?? 0
    const total = (n(f.qty_accepted) ?? 0) + (n(f.qty_rework) ?? 0) + (n(f.qty_rejected) ?? 0)
    if (qi && total > qi) return toast({ title: "Accepted, rework and rejected add up to more than inspected", variant: "destructive" })
    done.mutate(
      {
        id: job.drawing_id,
        operation_id: step.operation_id,
        operator_name: t(f.operator_name),
        work_date: f.work_date || null,
        required_dimension: t(f.required_dimension),
        observation: t(f.observation),
        qty_inspected: n(f.qty_inspected),
        qty_accepted: n(f.qty_accepted),
        qty_rework: n(f.qty_rework),
        qty_rejected: n(f.qty_rejected),
        remarks: t(f.remarks),
        note: t(f.note),
        ...(step.stage === 1 ? { raw_material_checked: true } : {}),
        ...(isSurface ? { surface_treatments: treatments.filter((x) => x !== "Other") } : {}),
      },
      { onSuccess: onClose },
    )
  }

  return (
    <FormDialog
      open={!!job && !!step}
      onOpenChange={(o) => !o && onClose()}
      title={job && step ? `${jobName(job)} · step ${step.sequence_no ?? step.sr_no}: ${step.process_name}` : ""}
      description={job && step ? `${step.machine_name} · ${job.drawing_name} · ${job.po_id} · ${fmtNumber(job.quantity)} ${job.unit}. Saved to row ${step.sr_no} of the job card.` : undefined}
      submitLabel={job?.next_step ? `Done, send to ${job.next_step.process_name} (${job.next_step.machine_name})` : "Done, send to quality check"}
      busy={done.isPending}
      wide
      onSubmit={submit}
    >
      {step?.stage === 1 && (
        <label className="flex items-start gap-3 rounded-lg bg-paper-2 p-3">
          <Checkbox checked={raw} onCheckedChange={(c) => setRaw(!!c)} className="mt-0.5" />
          <span>
            <span className="block text-base font-medium">Raw material checked</span>
            <span className="block text-sm text-ink-3">Grade, size and quantity match the drawing and the order.</span>
          </span>
        </label>
      )}
      {isSurface && (
        <Field label="Surface treatment">
          <Choice multi value={treatments} options={SURFACE_TREATMENTS} onChange={(v) => setTreatments(v as string[])} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Operator name" htmlFor="sp-op">
          <Input id="sp-op" value={f.operator_name} onChange={set("operator_name")} />
        </Field>
        <Field label="Date" htmlFor="sp-date">
          <Input id="sp-date" type="date" value={f.work_date} onChange={set("work_date")} />
        </Field>
        <Field label="Required dimension (L/W/T)" htmlFor="sp-req">
          <Input id="sp-req" value={f.required_dimension} onChange={set("required_dimension")} />
        </Field>
        <Field label="Observation" htmlFor="sp-obs">
          <Input id="sp-obs" value={f.observation} onChange={set("observation")} placeholder="Measured" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Qty inspected" htmlFor="sp-qi">
          <Input id="sp-qi" type="number" inputMode="decimal" min="0" value={f.qty_inspected} onChange={set("qty_inspected")} />
        </Field>
        <Field label="Accepted" htmlFor="sp-qa">
          <Input id="sp-qa" type="number" inputMode="decimal" min="0" value={f.qty_accepted} onChange={set("qty_accepted")} />
        </Field>
        <Field label="Rework" htmlFor="sp-qw">
          <Input id="sp-qw" type="number" inputMode="decimal" min="0" value={f.qty_rework} onChange={set("qty_rework")} />
        </Field>
        <Field label="Rejected" htmlFor="sp-qr">
          <Input id="sp-qr" type="number" inputMode="decimal" min="0" value={f.qty_rejected} onChange={set("qty_rejected")} />
        </Field>
      </div>
      <Field label="Remarks" htmlFor="sp-rem">
        <Input id="sp-rem" value={f.remarks} onChange={set("remarks")} placeholder="Checked" />
      </Field>
    </FormDialog>
  )
}

function HistoryDialog({ job, onClose }: { job: Drawing | null; onClose: () => void }) {
  const h = useStageHistory(job?.drawing_id)
  return (
    <FormDialog open={!!job} onOpenChange={(o) => !o && onClose()} title={`History: ${job ? jobName(job) : ""}`} submitLabel="Close" onSubmit={onClose}>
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
  const { can, user } = useAuth()
  const [params, setParams] = useSearchParams()
  // operators (no supervisor or QA rights) only work on the processes in their operator roles
  const operator = !(["drawings.write", "tasks.inspect", "orders.view", "production.view", "jobcards.manage"] as const).some((p) => can(p))
  const processes = useProcesses()
  const myProcesses = useMemo(
    () => (operator ? (processes.data ?? []).filter((p) => user?.process_ids.includes(p.process_id)) : []),
    [operator, processes.data, user],
  )
  const stages = useMemo(() => {
    if (!operator) return STAGES
    const mine = new Set(myProcesses.map((p) => p.stage))
    return STAGES.filter((s) => mine.has(s.n))
  }, [operator, myProcesses])
  const asked = Number(params.get("stage") ?? stages[0]?.n ?? 1)
  const stage = stages.some((s) => s.n === asked) ? asked : (stages[0]?.n ?? 1)
  const q = useDrawings()
  const { data: orders = [] } = usePurchaseOrders(undefined, can("orders.view"))
  const move = useMoveStage()
  const [working, setWorking] = useState<Drawing | null>(null)
  const [stepJob, setStepJob] = useState<Drawing | null>(null)
  const [history, setHistory] = useState<Drawing | null>(null)
  const [routeLine, setRouteLine] = useState<Drawing | null>(null)

  // a part enters Process once its job card sequence is set (or once it reached QC/dispatch)
  const onFloor = useMemo(() => (q.data ?? []).filter((d) => d.stage >= 7 || (d.job_card_id && d.job_card_required > 0)), [q.data])
  const waiting = useMemo(() => (q.data ?? []).filter((d) => d.stage < 7 && !(d.job_card_id && d.job_card_required > 0)), [q.data])
  const counts = useMemo(() => {
    const c: Record<number, number> = {}
    for (const d of onFloor) c[d.stage] = (c[d.stage] ?? 0) + 1
    return c
  }, [onFloor])
  const customerPo = (poId: string) => orders.find((o) => o.po_id === poId)?.customer_po_number
  const canMove = (s: number) => can("drawings.write") || (s === 7 && can("tasks.inspect"))

  return (
    <Page>
      <PageHeader
        title="Process"
        description={
          operator
            ? `Jobs waiting at your processes: ${myProcesses.map((p) => `${p.process_name} (${p.machine_name})`).join(", ") || "none yet"}. Complete a step to fill your row of the job card; the job then moves on to its next process.`
            : "Every order line follows the process sequence on its job card. Complete the current step to fill that row of the card and send the job to its next process."
        }
      />
      {operator && !processes.isLoading && myProcesses.length === 0 && (
        <div className="rounded-lg bg-paper-2 px-4 py-3 text-base">
          <span className="font-medium">You have no processes assigned yet.</span>{" "}
          <span className="text-ink-3">Ask an admin to add your processes (for example Cutting) to your user under Employees.</span>
        </div>
      )}
      {!operator && waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-paper-2 px-4 py-3 text-base">
          <span className="min-w-0 flex-1">
            <span className="font-medium">
              {waiting.length} {waiting.length === 1 ? "part is" : "parts are"} waiting for a job card sequence.
            </span>{" "}
            <span className="text-ink-3">They appear here at their first process once the sequence is set.</span>
          </span>
          <Button size="sm" variant="outline" asChild>
            <Link to="/job-cards">Open job cards</Link>
          </Button>
        </div>
      )}
      <Tabs value={String(stage)} onValueChange={(t) => setParams({ stage: t }, { replace: true })}>
        <TabsList>
          {stages.map((s) => (
            <TabsTrigger key={s.n} value={String(s.n)}>
              <span className="tnum text-ink-3">{s.n}</span> {s.short}
              {!!counts[s.n] && <span className={cn("rounded-full px-1.5 text-sm tnum", s.n === 8 ? "bg-success-soft text-success" : "bg-paper-3 text-ink-2")}>{counts[s.n]}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        {stages.map((s) => (
          <TabsContent key={s.n} value={String(s.n)} className="space-y-3">
            <p className="text-base text-ink-3">
              <span className="font-medium text-foreground">
                {s.n}. {s.name}.
              </span>{" "}
              {s.hint}
            </p>
            <DataTable
              rows={q.data && onFloor.filter((d) => d.stage === s.n)}
              isLoading={q.isLoading}
              error={q.error}
              onRetry={() => q.refetch()}
              rowKey={(d) => d.drawing_id}
              searchText={(d) => `${d.part_number ?? ""} ${d.drawing_name} ${d.drawing_id} ${d.po_id} ${d.company_name} ${customerPo(d.po_id) ?? ""}`}
              searchPlaceholder="Filter by drawing no., order or customer"
              searchParam="q"
              empty={{
                title: s.n === 8 ? "No finished jobs yet" : `Nothing at ${s.name.toLowerCase()}`,
                description: s.n === 7 ? "Parts come here when every process in their job card sequence is done." : "Parts come here when their next process in the job card sequence belongs to this stage.",
              }}
              columns={[
                {
                  header: "Drawing no.",
                  cell: (d) => (
                    <div className="min-w-[150px]">
                      <div className="whitespace-nowrap font-semibold tnum">{jobName(d)}</div>
                      <div className="text-sm text-ink-3">{d.part_number ? d.drawing_name : d.drawing_id}</div>
                    </div>
                  ),
                },
                {
                  header: "Job card",
                  cell: (d) =>
                    d.job_card_id ? (
                      <Link to={`/job-cards/${d.job_card_id}`} className="block hover:underline">
                        <Progress done={d.job_card_done} total={d.job_card_required} />
                      </Link>
                    ) : can("jobcards.manage") ? (
                      <Button size="sm" variant="ghost" onClick={() => setRouteLine(d)}>
                        <Plus /> Create
                      </Button>
                    ) : (
                      <Nil>None yet</Nil>
                    ),
                },
                {
                  header: "Order",
                  cell: (d) => (
                    <div>
                      {can("orders.view") ? (
                        <Link to={`/purchase/${d.po_id}`} className="tnum hover:underline">
                          {d.po_id}
                        </Link>
                      ) : (
                        <span className="tnum">{d.po_id}</span>
                      )}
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
                s.n <= 6
                  ? {
                      header: "Current step",
                      cell: (d) =>
                        d.current_step ? (
                          <div className="max-w-[280px] text-sm">
                            <div className="truncate font-medium text-foreground">
                              <span className="tnum">{d.current_step.sequence_no ?? d.current_step.sr_no}.</span> {d.current_step.process_name}{" "}
                              <span className="font-normal text-ink-3">({d.current_step.machine_name})</span>
                            </div>
                            <div className="truncate text-ink-3">
                              Then: {d.next_step ? `${d.next_step.process_name} (${d.next_step.machine_name})` : "quality check"}
                            </div>
                          </div>
                        ) : (
                          <Nil>{d.job_card_id ? "No process sequence on the card" : "No job card yet"}</Nil>
                        ),
                    }
                  : {
                      header: "From last stage",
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
                      {s.n <= 6 && d.current_step && (canMove(s.n) || (d.current_step.process_id != null && !!user?.process_ids.includes(d.current_step.process_id))) && (
                        <Button size="sm" variant="outline" onClick={() => setStepJob(d)}>
                          Complete step <ArrowRight />
                        </Button>
                      )}
                      {s.n <= 6 && !d.current_step && d.job_card_id && canMove(s.n) && (
                        <Button size="sm" variant="outline" onClick={() => setWorking(d)}>
                          Move on <ArrowRight />
                        </Button>
                      )}
                      {s.n === 7 && canMove(s.n) && (
                        <Button size="sm" variant="outline" onClick={() => setWorking(d)}>
                          Check <ArrowRight />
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
      <StepDialog job={stepJob} onClose={() => setStepJob(null)} />
      <HistoryDialog job={history} onClose={() => setHistory(null)} />
      <JobCardRouteDialog line={routeLine} customerPo={routeLine ? customerPo(routeLine.po_id) : null} open={!!routeLine} onOpenChange={(o) => !o && setRouteLine(null)} />
    </Page>
  )
}
