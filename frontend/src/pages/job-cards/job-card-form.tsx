import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ChevronDown, FileText, Loader2, Plus, Trash2, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ErrorState, Field, FormSection, Loading, Page, PageHeader } from "@/components/common"
import { FormDialog } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { fmtNumber, isoDate, toDate } from "@/lib/format"
import {
  useCreateJobCard,
  useCreateProcess,
  useDrawings,
  useJobCard,
  useProcesses,
  usePurchaseOrders,
  useUpdateJobCard,
  useUploadJobCardDrawing,
  useUsers,
} from "@/lib/queries"
import { SURFACE_TREATMENTS, type JobCard, type JobCardOperation, type Process } from "@/lib/types"
import { cn } from "@/lib/utils"

interface Row {
  key: number
  process_id: number | null
  machine_name: string
  process_name: string
  sequence_no: string
  operator_name: string
  work_date: string
  required_dimension: string
  observation: string
  qty_inspected: string
  qty_accepted: string
  qty_rework: string
  qty_rejected: string
  remarks: string
}

let nextKey = 1
const num = (v: number | null | undefined) => (v == null ? "" : String(v))
const orNull = (s: string) => (s.trim() === "" ? null : s.trim())
const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s))

const rowFrom = (p: { process_id?: number | null; machine_name: string; process_name: string }): Row => ({
  key: nextKey++,
  process_id: p.process_id ?? null,
  machine_name: p.machine_name,
  process_name: p.process_name,
  sequence_no: "",
  operator_name: "",
  work_date: "",
  required_dimension: "",
  observation: "",
  qty_inspected: "",
  qty_accepted: "",
  qty_rework: "",
  qty_rejected: "",
  remarks: "",
})

const rowFromOp = (o: JobCardOperation): Row => ({
  ...rowFrom(o),
  sequence_no: num(o.sequence_no),
  operator_name: o.operator_name ?? "",
  work_date: o.work_date ?? "",
  required_dimension: o.required_dimension ?? "",
  observation: o.observation ?? "",
  qty_inspected: num(o.qty_inspected),
  qty_accepted: num(o.qty_accepted),
  qty_rework: num(o.qty_rework),
  qty_rejected: num(o.qty_rejected),
  remarks: o.remarks ?? "",
})

// ------------------------------------------------------------------ process picker
function ProcessPicker({ processes, onAdd }: { processes: Process[]; onAdd: (p: Process[]) => void }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<number[]>([])
  const byMachine = useMemo(() => {
    const m = new Map<string, Process[]>()
    for (const p of processes) m.set(p.machine_name, [...(m.get(p.machine_name) ?? []), p])
    return [...m.entries()]
  }, [processes])
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) setPicked([])
      }}
    >
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus /> Add processes <ChevronDown className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <ScrollArea className="h-80">
          <div className="p-2">
            {byMachine.map(([machine, list]) => (
              <div key={machine} className="mb-1">
                <div className="px-2 pb-1 pt-2 text-sm font-medium text-ink-3">{machine}</div>
                {list.map((p) => (
                  <label key={p.process_id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-paper-3">
                    <Checkbox
                      checked={picked.includes(p.process_id)}
                      onCheckedChange={(c) => setPicked(c ? [...picked, p.process_id] : picked.filter((x) => x !== p.process_id))}
                    />
                    <span className="text-base">{p.process_name}</span>
                    {p.operator_count > 0 && <span className="ml-auto text-sm text-ink-3 tnum">{p.operator_count} qualified</span>}
                  </label>
                ))}
              </div>
            ))}
          </div>
        </ScrollArea>
        <div className="flex items-center justify-between border-t border-rule p-2">
          <span className="text-sm text-ink-3 tnum">{picked.length} selected</span>
          <Button
            size="sm"
            disabled={!picked.length}
            onClick={() => {
              onAdd(processes.filter((p) => picked.includes(p.process_id)))
              setOpen(false)
              setPicked([])
            }}
          >
            Add to card
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function NewProcessDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (p: Process) => void }) {
  const create = useCreateProcess()
  const [machine, setMachine] = useState("")
  const [process, setProcess] = useState("")
  useEffect(() => {
    if (open) {
      setMachine("")
      setProcess("")
    }
  }, [open])
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New process"
      description="Adds it to the process list for every job card, then to this card. Assign people to it in Employees."
      submitLabel="Add process"
      busy={create.isPending}
      onSubmit={() =>
        create.mutate(
          { machine_name: machine, process_name: process },
          {
            onSuccess: (p) => {
              onCreated(p)
              onOpenChange(false)
            },
          },
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Machine" required htmlFor="np-machine">
          <Input id="np-machine" value={machine} onChange={(e) => setMachine(e.target.value)} placeholder="Honing Mc." required />
        </Field>
        <Field label="Process" required htmlFor="np-process">
          <Input id="np-process" value={process} onChange={(e) => setProcess(e.target.value)} placeholder="Honing" required />
        </Field>
      </div>
    </FormDialog>
  )
}

// ------------------------------------------------------------------ form
function JobCardFormInner({ existing }: { existing?: JobCard }) {
  const navigate = useNavigate()
  const { data: processes = [] } = useProcesses()
  const { data: users = [] } = useUsers(true)
  const { data: drawings = [] } = useDrawings()
  const { data: orders = [] } = usePurchaseOrders()
  const create = useCreateJobCard()
  const update = useUpdateJobCard()
  const upload = useUploadJobCardDrawing()
  const fileInput = useRef<HTMLInputElement>(null)

  const [source, setSource] = useState(existing?.drawing_id ?? "")
  const [h, setH] = useState({
    drawing_number: existing?.drawing_number ?? "",
    part_name: existing?.part_name ?? "",
    revision: existing?.revision ?? "0.0",
    customer_name: existing?.customer_name ?? "",
    po_number: existing?.po_number ?? "",
    quantity: existing ? String(existing.quantity) : "1",
    estimated_time: existing?.estimated_time ?? "",
    format_no: existing?.format_no ?? "VE/QA/04",
    surface_treatment_other: existing?.surface_treatment_other ?? "",
    machine_down_time: existing?.machine_down_time ?? "",
    prepared_by: existing?.prepared_by ?? "",
    inspected_by: existing?.inspected_by ?? "",
    approved_by: existing?.approved_by ?? "",
    notes: existing?.notes ?? "",
  })
  const [links, setLinks] = useState({ company_id: existing?.company_id ?? null, po_id: existing?.po_id ?? null, drawing_id: existing?.drawing_id ?? null })
  const [startDate, setStartDate] = useState<Date | undefined>(existing?.start_date ? toDate(existing.start_date) : undefined)
  const [completionDate, setCompletionDate] = useState<Date | undefined>(existing?.completion_date ? toDate(existing.completion_date) : undefined)
  const [treatments, setTreatments] = useState<string[]>(existing?.surface_treatments ?? [])
  const [rows, setRows] = useState<Row[]>(existing ? existing.operations.map(rowFromOp) : [])
  const [file, setFile] = useState<File | null>(null)
  const [newProcessOpen, setNewProcessOpen] = useState(false)

  const set = (k: keyof typeof h) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setH({ ...h, [k]: e.target.value })
  const updateRow = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const moveRow = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= rows.length) return
    const next = [...rows]
    ;[next[i], next[j]] = [next[j], next[i]]
    setRows(next)
  }

  // start from a purchase-order line
  const applySource = (drawingId: string) => {
    setSource(drawingId)
    const d = drawings.find((x) => x.drawing_id === drawingId)
    if (!d) return
    const po = orders.find((o) => o.po_id === d.po_id)
    setH({
      ...h,
      drawing_number: d.part_number || d.drawing_name,
      part_name: d.drawing_name,
      customer_name: d.company_name,
      po_number: po?.customer_po_number || d.po_id,
      quantity: String(d.quantity),
    })
    setLinks({ company_id: d.company_id, po_id: d.po_id, drawing_id: d.drawing_id })
    if (!rows.length && d.task_types.length) {
      // suggest rows from the operations listed on the drawing
      const suggested = d.task_types
        .map((t) => processes.find((p) => p.process_name.toLowerCase() === t.task_type_name.toLowerCase() || p.machine_name.toLowerCase().startsWith(t.task_type_name.toLowerCase())))
        .filter((p): p is Process => !!p)
      if (suggested.length) setRows(suggested.map(rowFrom))
    }
  }

  const operatorOptions = (r: Row) => {
    const qualified = users.filter((u) => r.process_id != null && u.process_ids.includes(r.process_id))
    const others = users.filter((u) => !qualified.includes(u))
    return { qualified, others }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!h.drawing_number.trim()) {
      toast({ title: "Enter the drawing number", description: "The job card is listed by its drawing number.", variant: "destructive" })
      return document.getElementById("jc-dwg")?.focus()
    }
    if (!(Number(h.quantity) > 0)) {
      toast({ title: "Enter the batch quantity", variant: "destructive" })
      return document.getElementById("jc-qty")?.focus()
    }
    const bad = rows.find((r) => !r.machine_name.trim() || !r.process_name.trim())
    if (bad) return toast({ title: "Every row needs a machine and a process", variant: "destructive" })

    const body = {
      drawing_number: h.drawing_number.trim(),
      part_name: orNull(h.part_name),
      revision: orNull(h.revision),
      customer_name: orNull(h.customer_name),
      po_number: orNull(h.po_number),
      quantity: Number(h.quantity),
      estimated_time: orNull(h.estimated_time),
      format_no: h.format_no.trim() || "VE/QA/04",
      start_date: startDate ? isoDate(startDate) : null,
      completion_date: completionDate ? isoDate(completionDate) : null,
      surface_treatments: treatments,
      surface_treatment_other: orNull(h.surface_treatment_other),
      machine_down_time: orNull(h.machine_down_time),
      prepared_by: orNull(h.prepared_by),
      inspected_by: orNull(h.inspected_by),
      approved_by: orNull(h.approved_by),
      notes: orNull(h.notes),
      ...links,
      operations: rows.map((r) => {
        const user = users.find((u) => (u.full_name ?? u.username).toLowerCase() === r.operator_name.trim().toLowerCase())
        return {
          process_id: r.process_id,
          machine_name: r.machine_name.trim(),
          process_name: r.process_name.trim(),
          sequence_no: r.sequence_no ? Number(r.sequence_no) : null,
          operator_id: user?.user_id ?? null,
          operator_name: orNull(r.operator_name),
          work_date: r.work_date || null,
          required_dimension: orNull(r.required_dimension),
          observation: orNull(r.observation),
          qty_inspected: numOrNull(r.qty_inspected),
          qty_accepted: numOrNull(r.qty_accepted),
          qty_rework: numOrNull(r.qty_rework),
          qty_rejected: numOrNull(r.qty_rejected),
          remarks: orNull(r.remarks),
        }
      }),
    }
    try {
      const saved = existing ? await update.mutateAsync({ id: existing.job_card_id, ...body }) : await create.mutateAsync(body)
      if (file) await upload.mutateAsync({ id: saved.job_card_id, file })
      navigate(`/job-cards/${saved.job_card_id}`)
    } catch {
      // the mutation showed the reason
    }
  }

  const busy = create.isPending || update.isPending || upload.isPending
  const openLines = drawings.filter((d) => !d.dispatch)

  return (
    <Page>
      <PageHeader
        title={existing ? `Edit job card ${existing.drawing_number}` : "New job card"}
        description={`Format ${h.format_no || "VE/QA/04"}. The card is listed by its drawing number; everyone can view it once saved.`}
      />
      <form onSubmit={submit} noValidate>
        {!existing && (
          <FormSection title="Start from an order" description="Optional. Picks up the part, customer, PO and quantity from a line on a purchase order.">
            <Field label="Purchase-order line">
              <Select value={source} onValueChange={applySource}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a line, or fill in the card by hand" />
                </SelectTrigger>
                <SelectContent>
                  {openLines.map((d) => (
                    <SelectItem key={d.drawing_id} value={d.drawing_id}>
                      {d.part_number ? `${d.part_number} · ` : ""}
                      {d.drawing_name} · {d.po_id} · {fmtNumber(d.quantity)} {d.unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FormSection>
        )}

        <FormSection title="Part" description="Header of the job card.">
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_100px]">
            <Field label="Part / drawing number" htmlFor="jc-dwg" required hint="The card's name in every list.">
              <Input id="jc-dwg" value={h.drawing_number} onChange={set("drawing_number")} placeholder="8-101-870-035" className="tnum" required />
            </Field>
            <Field label="Part name" htmlFor="jc-part">
              <Input id="jc-part" value={h.part_name} onChange={set("part_name")} placeholder="Swivel head" />
            </Field>
            <Field label="Rev." htmlFor="jc-rev">
              <Input id="jc-rev" value={h.revision} onChange={set("revision")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Customer" htmlFor="jc-cust">
              <Input id="jc-cust" value={h.customer_name} onChange={set("customer_name")} />
            </Field>
            <Field label="P.O. / work order" htmlFor="jc-po">
              <Input id="jc-po" value={h.po_number} onChange={set("po_number")} className="tnum" />
            </Field>
            <Field label="Quantity / batch" htmlFor="jc-qty" required>
              <Input id="jc-qty" type="number" inputMode="decimal" min="0" step="any" value={h.quantity} onChange={set("quantity")} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Estimated time" htmlFor="jc-est">
              <Input id="jc-est" value={h.estimated_time} onChange={set("estimated_time")} placeholder="6 hours" />
            </Field>
            <Field label="Start date" htmlFor="jc-start">
              <DatePicker id="jc-start" date={startDate} setDate={setStartDate} />
            </Field>
            <Field label="Completion date" htmlFor="jc-done" hint="Set when the batch is finished.">
              <DatePicker id="jc-done" date={completionDate} setDate={setCompletionDate} />
            </Field>
            <Field label="Format no." htmlFor="jc-format">
              <Input id="jc-format" value={h.format_no} onChange={set("format_no")} />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Drawing" description="The part drawing everyone sees with this card. PDF or image, up to 10 MB.">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-input/60 bg-paper-2 px-4 py-4">
            <FileText className="h-5 w-5 text-ink-3" />
            <div className="min-w-0 flex-1 text-base">
              {file ? (
                <span className="font-medium">{file.name}</span>
              ) : existing?.has_drawing ? (
                <span>
                  <span className="font-medium">{existing.drawing_file_name}</span> <span className="text-ink-3">is attached. Choose a file to replace it.</span>
                </span>
              ) : (
                <span className="text-ink-3">No drawing attached yet.</span>
              )}
            </div>
            {file && (
              <Button size="icon-sm" variant="ghost" aria-label="Clear the chosen file" onClick={() => setFile(null)}>
                <X />
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              <Upload /> {file || existing?.has_drawing ? "Choose another" : "Choose drawing"}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f && f.size > 10 * 1024 * 1024) return toast({ title: "The drawing is larger than 10 MB", variant: "destructive" })
                if (f) setFile(f)
              }}
            />
          </div>
        </FormSection>

        <section className="space-y-3 border-t border-rule py-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-md font-semibold">Processes</h2>
              <p className="text-base text-ink-3">
                Rows in the order they are done. The operator list shows people qualified for the process first; you can also type a name.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ProcessPicker processes={processes} onAdd={(ps) => setRows([...rows, ...ps.map(rowFrom)])} />
              <Button size="sm" variant="outline" onClick={() => setNewProcessOpen(true)}>
                <Plus /> New process
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRows([...rows, rowFrom({ machine_name: "", process_name: "" })])}>
                <Plus /> Blank row
              </Button>
            </div>
          </div>
          {rows.length === 0 ? (
            <div className="rounded-lg bg-paper-2 px-5 py-6 text-base text-ink-3">No processes yet. Add them from the list, create a new one, or add a blank row.</div>
          ) : (
            <Table className="min-w-[1560px] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[44px]">Sr.</TableHead>
                  <TableHead className="w-[130px]">Machine</TableHead>
                  <TableHead className="w-[130px]">Process</TableHead>
                  <TableHead className="w-[64px]">Seq.</TableHead>
                  <TableHead className="w-[160px]">Operator</TableHead>
                  <TableHead className="w-[140px]">Date</TableHead>
                  <TableHead className="w-[150px]">Required dimension</TableHead>
                  <TableHead className="w-[150px]">Observation</TableHead>
                  <TableHead className="w-[76px]">Qty insp.</TableHead>
                  <TableHead className="w-[76px]">Accepted</TableHead>
                  <TableHead className="w-[76px]">Rework</TableHead>
                  <TableHead className="w-[76px]">Rejected</TableHead>
                  <TableHead className="w-[140px]">Remarks</TableHead>
                  <TableHead className="w-[96px]">
                    <span className="sr-only">Order and remove</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => {
                  const { qualified, others } = operatorOptions(r)
                  const listId = `ops-${r.key}`
                  return (
                    <TableRow key={r.key} className="hover:bg-transparent">
                      <TableCell className="tnum text-ink-3">{i + 1}</TableCell>
                      <TableCell>
                        <Input aria-label="Machine" value={r.machine_name} onChange={(e) => updateRow(r.key, { machine_name: e.target.value, process_id: null })} className="h-8" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Process" value={r.process_name} onChange={(e) => updateRow(r.key, { process_name: e.target.value, process_id: null })} className="h-8" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Sequence" type="number" min="1" value={r.sequence_no} onChange={(e) => updateRow(r.key, { sequence_no: e.target.value })} className="h-8" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Operator" list={listId} value={r.operator_name} onChange={(e) => updateRow(r.key, { operator_name: e.target.value })} className={cn("h-8", qualified.length > 0 && "placeholder:text-ink-3")} placeholder={qualified.length ? `${qualified.length} qualified` : "Name"} />
                        <datalist id={listId}>
                          {qualified.map((u) => (
                            <option key={u.user_id} value={u.full_name ?? u.username}>
                              Qualified
                            </option>
                          ))}
                          {others.map((u) => (
                            <option key={u.user_id} value={u.full_name ?? u.username} />
                          ))}
                        </datalist>
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Date" type="date" value={r.work_date} onChange={(e) => updateRow(r.key, { work_date: e.target.value })} className="h-8" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Required dimension" value={r.required_dimension} onChange={(e) => updateRow(r.key, { required_dimension: e.target.value })} className="h-8" placeholder="105 x 50 x 20" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Observation" value={r.observation} onChange={(e) => updateRow(r.key, { observation: e.target.value })} className="h-8" />
                      </TableCell>
                      {(["qty_inspected", "qty_accepted", "qty_rework", "qty_rejected"] as const).map((k) => (
                        <TableCell key={k}>
                          <Input aria-label={k.replace("qty_", "Quantity ")} type="number" inputMode="decimal" min="0" step="any" value={r[k]} onChange={(e) => updateRow(r.key, { [k]: e.target.value })} className="h-8 text-right" />
                        </TableCell>
                      ))}
                      <TableCell>
                        <Input aria-label="Remarks" value={r.remarks} onChange={(e) => updateRow(r.key, { remarks: e.target.value })} className="h-8" />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-0.5">
                          <Button size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => moveRow(i, -1)}>
                            ↑
                          </Button>
                          <Button size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => moveRow(i, 1)}>
                            ↓
                          </Button>
                          <Button size="icon-sm" variant="ghost" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </section>

        <FormSection title="Surface treatment" description="Tick what applies.">
          <div className="grid gap-2 sm:grid-cols-3">
            {SURFACE_TREATMENTS.map((t) => (
              <label key={t} className="flex items-center gap-2.5 text-base">
                <Checkbox checked={treatments.includes(t)} onCheckedChange={(c) => setTreatments(c ? [...treatments, t] : treatments.filter((x) => x !== t))} />
                {t}
              </label>
            ))}
          </div>
          <Field label="Other (specify)" htmlFor="jc-other">
            <Input id="jc-other" value={h.surface_treatment_other} onChange={set("surface_treatment_other")} />
          </Field>
        </FormSection>

        <FormSection title="Sign-off" description="Down time and who prepared, inspected and approved the card.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Machine down time" htmlFor="jc-down">
              <Input id="jc-down" value={h.machine_down_time} onChange={set("machine_down_time")} placeholder="6 hours" />
            </Field>
            <Field label="Prepared by" htmlFor="jc-prep">
              <Input id="jc-prep" value={h.prepared_by} onChange={set("prepared_by")} />
            </Field>
            <Field label="Inspected by" htmlFor="jc-insp">
              <Input id="jc-insp" value={h.inspected_by} onChange={set("inspected_by")} />
            </Field>
            <Field label="Approved by" htmlFor="jc-appr">
              <Input id="jc-appr" value={h.approved_by} onChange={set("approved_by")} />
            </Field>
          </div>
          <Field label="Notes" htmlFor="jc-notes">
            <Textarea id="jc-notes" value={h.notes} onChange={set("notes")} />
          </Field>
        </FormSection>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-rule pt-6">
          <span className="mr-auto text-base text-ink-3 tnum">
            {rows.length} {rows.length === 1 ? "process" : "processes"} · batch of {h.quantity || 0}
          </span>
          <Button variant="outline" onClick={() => navigate(existing ? `/job-cards/${existing.job_card_id}` : "/job-cards")}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {existing ? "Save job card" : "Create job card"}
          </Button>
        </div>
      </form>
      <NewProcessDialog open={newProcessOpen} onOpenChange={setNewProcessOpen} onCreated={(p) => setRows([...rows, rowFrom(p)])} />
    </Page>
  )
}

export function NewJobCardPage() {
  return <JobCardFormInner />
}

export function EditJobCardPage() {
  const { id } = useParams()
  const { data, isLoading, error, refetch } = useJobCard(id)
  if (isLoading) return <Page><Loading rows={6} /></Page>
  if (error || !data)
    return (
      <Page>
        <ErrorState error={error} onRetry={() => refetch()} />
        <Button variant="outline" asChild>
          <Link to="/job-cards">Back to job cards</Link>
        </Button>
      </Page>
    )
  return <JobCardFormInner existing={data} />
}
