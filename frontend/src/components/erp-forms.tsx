import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react"
import { parseISO } from "date-fns"
import { ChevronDown, Loader2, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Field } from "@/components/common"
import { fmtMoney, isoDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  useCreateCompany,
  useCreateDrawing,
  useCreateIssue,
  useCreateTask,
  useDrawings,
  useInventory,
  useTaskTypes,
  useUpdateCompany,
  useUpdateDrawing,
  useUsers,
} from "@/lib/queries"
import type { Company, Drawing, Severity } from "@/lib/types"

// ---------------------------------------------------------------- generic dialog shell
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitLabel,
  busy,
  children,
  wide,
  xl,
  destructive,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: string
  onSubmit: () => void
  submitLabel: string
  busy?: boolean
  children: ReactNode
  wide?: boolean
  /** very wide, for tables such as job card rows */
  xl?: boolean
  destructive?: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[92dvh] overflow-y-auto", xl ? "sm:max-w-6xl" : wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            onSubmit()
          }}
          className="min-w-0 space-y-5"
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="min-w-0 space-y-4">{children}</div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy} variant={destructive ? "destructive-solid" : "default"}>
              {busy && <Loader2 className="animate-spin" />}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- task-type multi select
export function TaskTypePicker({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const { data: types = [] } = useTaskTypes()
  const names = types.filter((t) => value.includes(t.task_type_id)).map((t) => t.task_type_name)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-between px-3 font-normal">
          <span className="truncate text-left">{names.length ? names.join(", ") : <span className="text-ink-3">Choose operations</span>}</span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <ScrollArea className="h-72">
          <div className="p-2">
            {types.map((t) => {
              const checked = value.includes(t.task_type_id)
              return (
                <label key={t.task_type_id} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-paper-3">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(c) => onChange(c ? [...value, t.task_type_id] : value.filter((v) => v !== t.task_type_id))}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-base font-medium">{t.task_type_name}</span>
                    {t.task_type_details && <span className="block text-sm text-ink-3">{t.task_type_details}</span>}
                  </span>
                </label>
              )
            })}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------- company
export function CompanyDialog({ open, onOpenChange, company }: { open: boolean; onOpenChange: (o: boolean) => void; company?: Company | null }) {
  const create = useCreateCompany()
  const update = useUpdateCompany()
  const [form, setForm] = useState({ company_name: "", contact_person: "", email: "", phone: "", gstin: "", is_active: true })

  useEffect(() => {
    if (open)
      setForm({
        company_name: company?.company_name ?? "",
        contact_person: company?.contact_person ?? "",
        email: company?.email ?? "",
        phone: company?.phone ?? "",
        gstin: company?.gstin ?? "",
        is_active: company?.is_active ?? true,
      })
  }, [open, company])

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const submit = () => {
    const body = { ...form, contact_person: form.contact_person || null, email: form.email || null, phone: form.phone || null, gstin: form.gstin.trim().toUpperCase() || null }
    const opts = { onSuccess: () => onOpenChange(false) }
    if (company) update.mutate({ id: company.company_id, ...body }, opts)
    else create.mutate(body, opts)
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={company ? `Edit ${company.company_id}` : "Add company"}
      description="Customers who place purchase orders."
      onSubmit={submit}
      submitLabel={company ? "Save changes" : "Add company"}
      busy={create.isPending || update.isPending}
    >
      <Field label="Company name" required htmlFor="c-name">
        <Input id="c-name" value={form.company_name} onChange={set("company_name")} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact person" htmlFor="c-contact">
          <Input id="c-contact" value={form.contact_person} onChange={set("contact_person")} />
        </Field>
        <Field label="Phone" htmlFor="c-phone">
          <Input id="c-phone" value={form.phone} onChange={set("phone")} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="c-email">
          <Input id="c-email" type="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="GSTIN" htmlFor="c-gstin" hint="Used to recognise their purchase orders.">
          <Input id="c-gstin" value={form.gstin} onChange={set("gstin")} placeholder="27AAAAA0000A1Z5" className="tnum" />
        </Field>
      </div>
      <label className="flex items-center gap-3 text-base">
        <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} /> Active
      </label>
    </FormDialog>
  )
}

// ---------------------------------------------------------------- drawing
export function DrawingDialog({
  open,
  onOpenChange,
  poId,
  drawing,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  poId: string
  drawing?: Drawing | null
}) {
  const create = useCreateDrawing()
  const update = useUpdateDrawing()
  const empty = { name: "", part: "", item: "", qty: "1", unit: "PC", rate: "", due: "" }
  const [f, setF] = useState(empty)
  const [types, setTypes] = useState<number[]>([])
  useEffect(() => {
    if (open) {
      setF(
        drawing
          ? {
              name: drawing.drawing_name,
              part: drawing.part_number ?? "",
              item: drawing.item_no ?? "",
              qty: String(drawing.quantity),
              unit: drawing.unit,
              rate: drawing.unit_price != null ? String(drawing.unit_price) : "",
              due: drawing.delivery_date ?? "",
            }
          : empty,
      )
      setTypes(drawing?.task_types.map((t) => t.task_type_id) ?? [])
    }
  }, [open, drawing]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const submit = () => {
    if (!(Number(f.qty) > 0)) return document.getElementById("d-qty")?.focus()
    const body = {
      drawing_name: f.name,
      task_type_ids: types,
      part_number: f.part.trim() || null,
      item_no: f.item.trim() || null,
      quantity: Number(f.qty),
      unit: f.unit.trim().toUpperCase() || "PC",
      unit_price: f.rate === "" ? null : Number(f.rate),
      delivery_date: f.due || null,
    }
    const opts = { onSuccess: () => onOpenChange(false) }
    if (drawing) update.mutate({ id: drawing.drawing_id, ...body }, opts)
    else create.mutate({ po_id: poId, ...body }, opts)
  }
  const amount = (Number(f.qty) || 0) * (Number(f.rate) || 0)
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={drawing ? `Edit ${drawing.drawing_name}` : `Add a line to ${poId}`}
      onSubmit={submit}
      submitLabel={drawing ? "Save changes" : "Add line"}
      busy={create.isPending || update.isPending}
      wide
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_180px_100px]">
        <Field label="Description" required htmlFor="d-name">
          <Input id="d-name" value={f.name} onChange={set("name")} required placeholder="Bracket" />
        </Field>
        <Field label="Drawing no." htmlFor="d-part">
          <Input id="d-part" value={f.part} onChange={set("part")} placeholder="PART-1001" className="tnum" />
        </Field>
        <Field label="Item" htmlFor="d-item">
          <Input id="d-item" value={f.item} onChange={set("item")} placeholder="00010" className="tnum" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Quantity" required htmlFor="d-qty">
          <Input id="d-qty" type="number" inputMode="decimal" min="0" step="any" value={f.qty} onChange={set("qty")} required aria-invalid={!(Number(f.qty) > 0)} />
        </Field>
        <Field label="Unit" htmlFor="d-unit">
          <Input id="d-unit" value={f.unit} onChange={set("unit")} />
        </Field>
        <Field label="Rate (₹)" htmlFor="d-rate" hint={f.rate ? `Amount ${fmtMoney(amount)}` : undefined}>
          <Input id="d-rate" type="number" inputMode="decimal" min="0" step="0.01" value={f.rate} onChange={set("rate")} />
        </Field>
        <Field label="Delivery date" htmlFor="d-due" hint="Blank uses the order deadline.">
          <Input id="d-due" type="date" value={f.due} onChange={set("due")} />
        </Field>
      </div>
      <Field label="Operations required" hint="The machining steps this part goes through.">
        <TaskTypePicker value={types} onChange={setTypes} />
      </Field>
    </FormDialog>
  )
}

// ---------------------------------------------------------------- task
export function TaskDialog({
  open,
  onOpenChange,
  drawingId,
  poId,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  /** fix the drawing (e.g. from an order page) */
  drawingId?: string
  /** restrict the drawing list to one order */
  poId?: string
}) {
  const create = useCreateTask()
  const { data: drawings = [] } = useDrawings(poId ? { po_id: poId } : { dispatch: false })
  const { data: types = [] } = useTaskTypes()
  const { data: users = [] } = useUsers(true)
  const { data: inventory = [] } = useInventory()

  const [drawing, setDrawing] = useState("")
  const [typeId, setTypeId] = useState("")
  const [userId, setUserId] = useState("")
  const [due, setDue] = useState<Date | undefined>()
  const [details, setDetails] = useState("")
  const [materials, setMaterials] = useState<{ material_id: string; quantity: string }[]>([])

  useEffect(() => {
    if (open) {
      setDrawing(drawingId ?? "")
      setTypeId("")
      setUserId("")
      setDue(undefined)
      setDetails("")
      setMaterials([])
    }
  }, [open, drawingId])

  const selectedDrawing = drawings.find((d) => d.drawing_id === drawing)
  // operations listed on the drawing first, then the rest
  const orderedTypes = useMemo(() => {
    const req = new Set(selectedDrawing?.task_types.map((t) => t.task_type_id))
    return [...types].sort((a, b) => Number(req.has(b.task_type_id)) - Number(req.has(a.task_type_id)))
  }, [types, selectedDrawing])
  const required = new Set(selectedDrawing?.task_types.map((t) => t.task_type_id))
  const workers = [...users].sort((a, b) => Number(b.group_name === "Worker") - Number(a.group_name === "Worker"))

  const submit = () => {
    if (!drawing || !typeId || !userId || !due) return
    create.mutate(
      {
        drawing_id: drawing,
        type_id: Number(typeId),
        user_id: userId,
        due_date: isoDate(due),
        details: details || null,
        materials: materials.filter((m) => m.material_id && Number(m.quantity) > 0).map((m) => ({ material_id: m.material_id, quantity: Number(m.quantity) })),
      },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Assign task"
      description="Create a production task for a worker. Issued materials are deducted from inventory."
      onSubmit={submit}
      submitLabel="Assign task"
      busy={create.isPending}
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Drawing" required>
          <Select value={drawing} onValueChange={setDrawing} disabled={!!drawingId}>
            <SelectTrigger>
              <SelectValue placeholder="Select drawing" />
            </SelectTrigger>
            <SelectContent>
              {drawings.map((d) => (
                <SelectItem key={d.drawing_id} value={d.drawing_id}>
                  {d.drawing_id} · {d.drawing_name} ({d.po_id})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Operation" required>
          <Select value={typeId} onValueChange={setTypeId}>
            <SelectTrigger>
              <SelectValue placeholder="Select operation" />
            </SelectTrigger>
            <SelectContent>
              {orderedTypes.map((t) => (
                <SelectItem key={t.task_type_id} value={String(t.task_type_id)}>
                  {t.task_type_name}
                  {required.has(t.task_type_id) ? " (on drawing)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Assign to" required>
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger>
              <SelectValue placeholder="Select employee" />
            </SelectTrigger>
            <SelectContent>
              {workers.map((u) => (
                <SelectItem key={u.user_id} value={u.user_id}>
                  {u.full_name ?? u.username} · {u.group_name} ({u.open_tasks} open)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Due date" required>
          <DatePicker date={due} setDate={setDue} />
        </Field>
      </div>
      
      <Field label="Instructions">
        <Textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={2} placeholder="Tolerances, fixtures, setup notes" />
      </Field>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-ink-2">Materials issued from stock</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => setMaterials([...materials, { material_id: "", quantity: "1" }])}>
            <Plus /> Add material
          </Button>
        </div>
        {materials.length === 0 && <p className="text-sm text-ink-3">None. Add materials if this task consumes stock.</p>}
        {materials.map((m, i) => {
          const item = inventory.find((x) => x.material_id === m.material_id)
          return (
            <div key={i} className="flex items-center gap-2">
              <Select value={m.material_id} onValueChange={(v) => setMaterials(materials.map((x, j) => (j === i ? { ...x, material_id: v } : x)))}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select material" />
                </SelectTrigger>
                <SelectContent>
                  {inventory
                    .filter((x) => x.material_qty > 0)
                    .map((x) => (
                      <SelectItem key={x.material_id} value={x.material_id}>
                        {x.material_name} ({x.material_qty} {x.unit})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                max={item?.material_qty}
                className="w-28"
                value={m.quantity}
                onChange={(e) => setMaterials(materials.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
              />
              <span className="w-10 text-sm text-ink-3">{item?.unit}</span>
              <Button type="button" variant="ghost" size="icon" onClick={() => setMaterials(materials.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          )
        })}
      </div>
    </FormDialog>
  )
}

// ---------------------------------------------------------------- quality issue
export function IssueDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateIssue()
  const { data: drawings = [] } = useDrawings()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [severity, setSeverity] = useState<Severity>("Medium")
  const [drawing, setDrawing] = useState("none")
  useEffect(() => {
    if (open) {
      setTitle("")
      setDescription("")
      setSeverity("Medium")
      setDrawing("none")
    }
  }, [open])

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Report quality issue"
      description="Log a non-conformance found during production or inspection."
      onSubmit={() =>
        create.mutate(
          { title, description: description || undefined, severity, drawing_id: drawing === "none" ? null : drawing },
          { onSuccess: () => onOpenChange(false) },
        )
      }
      submitLabel="Report issue"
      busy={create.isPending}
    >
      <Field label="Title" required htmlFor="q-title">
        <Input id="q-title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Bore diameter oversize" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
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
        <Field label="Drawing">
          <Select value={drawing} onValueChange={setDrawing}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not linked</SelectItem>
              {drawings.map((d) => (
                <SelectItem key={d.drawing_id} value={d.drawing_id}>
                  {d.drawing_id} · {d.drawing_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field label="Description">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Measured values, batch, suspected cause" />
      </Field>
    </FormDialog>
  )
}

export const toDateOrUndefined = (s?: string | null) => (s ? parseISO(s) : undefined)
