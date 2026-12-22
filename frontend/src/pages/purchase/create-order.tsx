import { useRef, useState, type DragEvent, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { AlertTriangle, FileText, Loader2, Plus, Trash2, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormSection, Page, PageHeader } from "@/components/common"
import { CompanyDialog, TaskTypePicker } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth"
import { fmtMoney, fmtNumber, isoDate, toDate } from "@/lib/format"
import { useCompanies, useCreateCompany, useCreatePurchaseOrder, useParsePurchaseOrder } from "@/lib/queries"
import type { ParsedPurchaseOrder } from "@/lib/types"
import { cn } from "@/lib/utils"

interface Row {
  key: number
  item_no: string
  part_number: string
  drawing_name: string
  quantity: string
  unit: string
  unit_price: string
  delivery_date: string
  hsn_code: string | null
  task_type_ids: number[]
}

let nextKey = 1
const blankRow = (n: number): Row => ({
  key: nextKey++,
  item_no: String(n * 10).padStart(5, "0"),
  part_number: "",
  drawing_name: "",
  quantity: "1",
  unit: "PC",
  unit_price: "",
  delivery_date: "",
  hsn_code: null,
  task_type_ids: [],
})

const amount = (r: Row) => (Number(r.quantity) || 0) * (Number(r.unit_price) || 0)

// ------------------------------------------------------------------ PDF import panel
function ImportPanel({ parsed, busy, onFile, onClear }: { parsed: ParsedPurchaseOrder | null; busy: boolean; onFile: (f: File) => void; onClear: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) onFile(f)
  }

  if (parsed) {
    const qty = parsed.lines.reduce((s, l) => s + l.quantity, 0)
    return (
      <div className="space-y-3 rounded-lg border border-rule p-4">
        <div className="flex flex-wrap items-start gap-3">
          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-signal" />
          <div className="min-w-0 flex-1">
            <p className="text-base font-medium">Filled in from {parsed.file_name}</p>
            <p className="text-sm text-ink-3 tnum">
              PO {parsed.customer_po_number ?? "number not found"} · {parsed.lines.length} items · {fmtNumber(qty)} units
              {parsed.total != null && ` · ${fmtMoney(parsed.total)}`}. Check every field before creating the order.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />} Use another PDF
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Clear the import" onClick={onClear}>
            <X />
          </Button>
        </div>
        {parsed.warnings.length > 0 && (
          <ul className="space-y-1 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
            {parsed.warnings.map((w) => (
              <li key={w} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {w}
                  {parsed.duplicate_of && w.includes(parsed.duplicate_of) && (
                    <>
                      {" "}
                      <Link to={`/purchase/${parsed.duplicate_of}`} className="font-medium underline">
                        Open {parsed.duplicate_of}
                      </Link>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </div>
    )
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-lg border border-dashed px-5 py-5 transition-colors duration-micro",
        over ? "border-signal bg-signal-soft" : "border-input/60 bg-paper-2",
      )}
    >
      <Upload className="h-5 w-5 shrink-0 text-ink-3" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium">Import the customer's purchase order</p>
        <p className="text-sm text-ink-3">Drop the PDF here or choose it. The customer, PO number, dates, terms and every line item with its quantity and rate are filled in for you to check.</p>
      </div>
      <Button variant="outline" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <FileText />}
        {busy ? "Reading the PDF" : "Choose PDF"}
      </Button>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
    </div>
  )
}

// ------------------------------------------------------------------ page
export default function CreatePurchaseOrderPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { can } = useAuth()
  const { data: companies = [] } = useCompanies()
  const create = useCreatePurchaseOrder()
  const createCompany = useCreateCompany()
  const parse = useParsePurchaseOrder()

  const [parsed, setParsed] = useState<ParsedPurchaseOrder | null>(null)
  const [company, setCompany] = useState(params.get("company") ?? "")
  const [addNewCompany, setAddNewCompany] = useState(false)
  const [customerPo, setCustomerPo] = useState("")
  const [poDate, setPoDate] = useState<Date | undefined>()
  const [deadline, setDeadline] = useState<Date | undefined>()
  const [paymentTerms, setPaymentTerms] = useState("")
  const [deliveryTerms, setDeliveryTerms] = useState("")
  const [notes, setNotes] = useState("")
  const [manualValue, setManualValue] = useState("")
  const [rows, setRows] = useState<Row[]>([blankRow(1)])
  const [companyOpen, setCompanyOpen] = useState(false)

  const priced = rows.some((r) => r.unit_price !== "")
  const linesTotal = rows.reduce((s, r) => s + amount(r), 0)
  const totalQty = rows.reduce((s, r) => s + (Number(r.quantity) || 0), 0)
  const updateRow = (key: number, patch: Partial<Row>) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const applyParsed = (p: ParsedPurchaseOrder) => {
    setParsed(p)
    if (p.company_match) {
      setCompany(p.company_match.company_id)
      setAddNewCompany(false)
    } else if (p.company_name) {
      setCompany("")
      setAddNewCompany(true)
    }
    setCustomerPo(p.customer_po_number ?? "")
    setPoDate(p.po_date ? toDate(p.po_date) : undefined)
    setDeadline(p.deadline_date ? toDate(p.deadline_date) : undefined)
    setPaymentTerms(p.payment_terms ?? "")
    setDeliveryTerms(p.delivery_terms ?? "")
    if (p.lines.length)
      setRows(
        p.lines.map((l) => ({
          key: nextKey++,
          item_no: l.item_no,
          part_number: l.part_number,
          drawing_name: l.description,
          quantity: String(l.quantity),
          unit: l.unit,
          unit_price: String(l.unit_price),
          delivery_date: l.delivery_date ?? "",
          hsn_code: l.hsn_code,
          task_type_ids: [],
        })),
      )
  }

  const onFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf")
      return toast({ title: "Choose a PDF file", description: `${file.name} is not a PDF.`, variant: "destructive" })
    parse.mutate(file, { onSuccess: applyParsed })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fail = (description: string, focus?: string) => {
      toast({ title: "The order was not created", description, variant: "destructive" })
      if (focus) document.getElementById(focus)?.focus()
    }
    if (!company && !(addNewCompany && parsed?.company_name)) return fail("Choose the customer company.", "po-company")
    if (!deadline) return fail("Pick a deadline.", "po-deadline")
    const lines = rows.filter((r) => r.drawing_name.trim() || r.part_number.trim())
    const badQty = lines.find((r) => !(Number(r.quantity) > 0))
    if (badQty) return fail(`Item ${badQty.item_no}: enter a quantity above zero.`)
    const unnamed = lines.find((r) => !r.drawing_name.trim())
    if (unnamed) return fail(`Item ${unnamed.item_no}: enter a description.`)
    if (!priced && (manualValue === "" || Number(manualValue) < 0)) return fail("Enter the order value, or rates on the line items.", "po-value")

    let companyId = company
    try {
      if (!companyId && addNewCompany && parsed?.company_name) {
        const c = await createCompany.mutateAsync({
          company_name: parsed.company_name,
          gstin: parsed.company_gstin,
          contact_person: parsed.contact_person,
          email: parsed.contact_email,
          phone: parsed.contact_phone,
          is_active: true,
        })
        companyId = c.company_id
        setCompany(c.company_id)
        setAddNewCompany(false)
      }
      const po = await create.mutateAsync({
        company_id: companyId,
        deadline_date: isoDate(deadline),
        price: priced ? undefined : Number(manualValue),
        notes: notes || null,
        customer_po_number: customerPo.trim() || null,
        po_date: poDate ? isoDate(poDate) : null,
        payment_terms: paymentTerms || null,
        delivery_terms: deliveryTerms || null,
        source_file: parsed?.file_name ?? null,
        drawings: lines.map((r) => ({
          drawing_name: r.drawing_name.trim(),
          task_type_ids: r.task_type_ids,
          item_no: r.item_no || null,
          part_number: r.part_number.trim() || null,
          quantity: Number(r.quantity),
          unit: r.unit.trim() || "PC",
          unit_price: r.unit_price === "" ? null : Number(r.unit_price),
          delivery_date: r.delivery_date || null,
          hsn_code: r.hsn_code,
        })),
      })
      // next: set the job card sequence for each part; parts then appear on the Process tab
      navigate(`/purchase/${po.po_id}?setup=1`)
    } catch {
      // the mutation already showed the reason
    }
  }

  const busy = create.isPending || createCompany.isPending
  const pdfMismatch = parsed?.total != null && priced && Math.abs(parsed.total - linesTotal) > 0.5

  return (
    <Page>
      <PageHeader title="New purchase order" description="Import the customer's PDF or enter the order by hand. Our order number (PO-###) is assigned when you save." />
      <ImportPanel
        parsed={parsed}
        busy={parse.isPending}
        onFile={onFile}
        onClear={() => {
          setParsed(null)
          setAddNewCompany(false)
        }}
      />
      <form onSubmit={submit} noValidate className="mx-auto max-w-none">
        <FormSection title="Customer" description="The company that sent the order.">
          {addNewCompany && parsed?.company_name ? (
            <div className="space-y-3 rounded-lg bg-paper-2 p-4">
              <label className="flex items-start gap-3">
                <Checkbox checked onCheckedChange={(c) => !c && setAddNewCompany(false)} className="mt-0.5" />
                <span>
                  <span className="block text-base font-medium">Add {parsed.company_name} as a new company</span>
                  <span className="block text-sm text-ink-3">
                    {[parsed.company_gstin && `GSTIN ${parsed.company_gstin}`, parsed.contact_person, parsed.contact_email, parsed.contact_phone].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </label>
              <p className="text-sm text-ink-3">Untick to choose an existing company instead.</p>
            </div>
          ) : (
            <Field label="Customer" htmlFor="po-company" required>
              <div className="flex gap-2">
                <Select value={company} onValueChange={setCompany}>
                  <SelectTrigger id="po-company">
                    <SelectValue placeholder="Choose a company" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies
                      .filter((c) => c.is_active || c.company_id === company)
                      .map((c) => (
                        <SelectItem key={c.company_id} value={c.company_id}>
                          {c.company_name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {can("companies.write") && (
                  <Button variant="outline" onClick={() => setCompanyOpen(true)}>
                    <Plus /> New
                  </Button>
                )}
              </div>
            </Field>
          )}
        </FormSection>

        <FormSection title="Order" description="The customer's own PO number and dates, and the agreed terms.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Customer PO number" htmlFor="po-number" hint="As printed on their order.">
              <Input id="po-number" name="customer_po_number" autoComplete="off" value={customerPo} onChange={(e) => setCustomerPo(e.target.value)} placeholder="4500001234" className="tnum" />
            </Field>
            <Field label="PO date" htmlFor="po-date">
              <DatePicker id="po-date" date={poDate} setDate={setPoDate} />
            </Field>
            <Field label="Deadline" htmlFor="po-deadline" required hint="Latest delivery date on the order.">
              <DatePicker id="po-deadline" date={deadline} setDate={setDeadline} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Payment terms" htmlFor="po-pay">
              <Input id="po-pay" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="45 days net" />
            </Field>
            <Field label="Delivery terms" htmlFor="po-del">
              <Input id="po-del" value={deliveryTerms} onChange={(e) => setDeliveryTerms(e.target.value)} placeholder="FCA Pune, Incoterms 2020" />
            </Field>
          </div>
          <Field label="Notes" htmlFor="po-notes">
            <Textarea id="po-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Inspection reports, packing, special instructions" />
          </Field>
        </FormSection>

        <section className="space-y-3 border-t border-rule py-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-md font-semibold">Line items</h2>
              <p className="text-base text-ink-3">Each line is a part to manufacture. Choose its operations now or later from the order page.</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setRows([...rows, blankRow(rows.length + 1)])}>
              <Plus /> Add line
            </Button>
          </div>
          <Table className="min-w-[1240px] table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[92px]">Item</TableHead>
                <TableHead className="w-[150px]">Drawing no.</TableHead>
                <TableHead className="w-auto min-w-[220px]">Description</TableHead>
                <TableHead className="w-[84px] text-right">Qty</TableHead>
                <TableHead className="w-[68px]">Unit</TableHead>
                <TableHead className="w-[112px] text-right">Rate (₹)</TableHead>
                <TableHead className="w-[110px] text-right">Amount</TableHead>
                <TableHead className="w-[160px]">Delivery</TableHead>
                <TableHead className="w-[180px]">Operations</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Remove</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.key} className="hover:bg-transparent">
                  <TableCell>
                    <Input aria-label="Item number" value={r.item_no} onChange={(e) => updateRow(r.key, { item_no: e.target.value })} className="h-8 tnum" />
                  </TableCell>
                  <TableCell>
                    <Input aria-label="Drawing number" value={r.part_number} onChange={(e) => updateRow(r.key, { part_number: e.target.value })} placeholder="PART-1001" className="h-8 tnum" />
                  </TableCell>
                  <TableCell>
                    <Input aria-label="Description" value={r.drawing_name} onChange={(e) => updateRow(r.key, { drawing_name: e.target.value })} placeholder="Bracket" className="h-8" />
                    {r.hsn_code && <div className="mt-1 text-xs text-ink-3 tnum">HSN {r.hsn_code}</div>}
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label="Quantity"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={r.quantity}
                      onChange={(e) => updateRow(r.key, { quantity: e.target.value })}
                      aria-invalid={!(Number(r.quantity) > 0)}
                      className="h-8 text-right"
                    />
                  </TableCell>
                  <TableCell>
                    <Input aria-label="Unit" value={r.unit} onChange={(e) => updateRow(r.key, { unit: e.target.value.toUpperCase() })} className="h-8" />
                  </TableCell>
                  <TableCell>
                    <Input aria-label="Rate" type="number" inputMode="decimal" min="0" step="0.01" value={r.unit_price} onChange={(e) => updateRow(r.key, { unit_price: e.target.value })} className="h-8 text-right" />
                  </TableCell>
                  <TableCell className="text-right font-medium tnum">{r.unit_price === "" ? <span className="text-ink-3">None</span> : fmtMoney(amount(r))}</TableCell>
                  <TableCell>
                    <Input aria-label="Delivery date" type="date" value={r.delivery_date} onChange={(e) => updateRow(r.key, { delivery_date: e.target.value })} className="h-8" />
                  </TableCell>
                  <TableCell>
                    <TaskTypePicker value={r.task_type_ids} onChange={(ids) => updateRow(r.key, { task_type_ids: ids })} />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove item ${r.item_no}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={3} className="text-ink-3">
                  {rows.length} {rows.length === 1 ? "line" : "lines"}
                </TableCell>
                <TableCell className="text-right tnum">{fmtNumber(totalQty)}</TableCell>
                <TableCell />
                <TableCell className="text-right text-ink-3">Total</TableCell>
                <TableCell className="text-right tnum">{priced ? fmtMoney(linesTotal) : <span className="text-ink-3">None</span>}</TableCell>
                <TableCell colSpan={3} />
              </TableRow>
            </TableFooter>
          </Table>
          {pdfMismatch && (
            <p className="flex items-center gap-2 text-sm text-warning">
              <AlertTriangle className="h-3.5 w-3.5" /> The lines total {fmtMoney(linesTotal)}, but the PDF says {fmtMoney(parsed!.total)}.
            </p>
          )}
          {!priced && (
            <div className="max-w-xs pt-2">
              <Field label="Order value (₹)" htmlFor="po-value" required hint="No rates on the lines, so enter the total.">
                <Input id="po-value" type="number" inputMode="decimal" min="0" step="0.01" value={manualValue} onChange={(e) => setManualValue(e.target.value)} placeholder="125000" />
              </Field>
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-rule pt-6">
          <span className="mr-auto text-base text-ink-3 tnum">
            {fmtNumber(totalQty)} units · order value {priced ? fmtMoney(linesTotal) : manualValue ? fmtMoney(Number(manualValue)) : "not set"}
          </span>
          <Button variant="outline" onClick={() => navigate("/purchase")}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Create order
          </Button>
        </div>
      </form>
      <CompanyDialog open={companyOpen} onOpenChange={setCompanyOpen} />
    </Page>
  )
}
