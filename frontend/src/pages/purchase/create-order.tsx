import { useState, type FormEvent } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormSection, Page, PageHeader } from "@/components/common"
import { CompanyDialog, TaskTypePicker } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { fmtMoney, isoDate } from "@/lib/format"
import { useAuth } from "@/lib/auth"
import { useCompanies, useCreatePurchaseOrder } from "@/lib/queries"

interface DrawingRow {
  key: number
  drawing_name: string
  task_type_ids: number[]
}

export default function CreatePurchaseOrderPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: companies = [] } = useCompanies()
  const create = useCreatePurchaseOrder()
  const { can } = useAuth()

  const [company, setCompany] = useState(params.get("company") ?? "")
  const [deadline, setDeadline] = useState<Date | undefined>()
  const [price, setPrice] = useState("")
  const [notes, setNotes] = useState("")
  const [drawings, setDrawings] = useState<DrawingRow[]>([{ key: 1, drawing_name: "", task_type_ids: [] }])
  const [companyOpen, setCompanyOpen] = useState(false)

  const updateRow = (key: number, patch: Partial<DrawingRow>) => setDrawings(drawings.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const fail = (description: string, focus?: string) => {
      toast({ title: "The order was not created", description, variant: "destructive" })
      if (focus) document.getElementById(focus)?.focus()
    }
    if (!company) return fail("Choose the customer company.", "po-company")
    if (!deadline) return fail("Pick a deadline.", "po-deadline")
    if (price === "" || Number(price) < 0) return fail("Enter the order value in rupees.", "po-price")
    create.mutate(
      {
        company_id: company,
        deadline_date: isoDate(deadline),
        price: Number(price),
        notes: notes || null,
        drawings: drawings
          .filter((d) => d.drawing_name.trim())
          .map((d) => ({ drawing_name: d.drawing_name.trim(), task_type_ids: d.task_type_ids })),
      },
      { onSuccess: (po) => navigate(`/purchase/${po.po_id}`) },
    )
  }

  return (
    <Page narrow>
      <PageHeader title="New purchase order" description="The order number (PO-###) and drawing numbers are assigned when you save." />
      <form onSubmit={submit} noValidate>
        <FormSection title="Order" description="Who ordered, by when, and for how much.">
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deadline" htmlFor="po-deadline" required>
              <DatePicker id="po-deadline" date={deadline} setDate={setDeadline} />
            </Field>
            <Field label="Order value (₹)" htmlFor="po-price" required hint={price ? fmtMoney(Number(price)) : undefined}>
              <Input id="po-price" name="price" inputMode="decimal" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="125000" />
            </Field>
          </div>
          <Field label="Notes" htmlFor="po-notes" hint="Delivery terms or special instructions, if any.">
            <Textarea id="po-notes" name="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </FormSection>

        <FormSection title="Drawings" description="Each drawing is a part to manufacture, with the operations it goes through. You can add more later.">
          <ol className="space-y-3">
            {drawings.map((d, i) => (
              <li key={d.key} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <Field label={`Drawing ${i + 1} name`} htmlFor={`dr-${d.key}`}>
                  <Input id={`dr-${d.key}`} value={d.drawing_name} onChange={(e) => updateRow(d.key, { drawing_name: e.target.value })} placeholder="Gear shaft 32T" />
                </Field>
                <Field label="Operations">
                  <TaskTypePicker value={d.task_type_ids} onChange={(ids) => updateRow(d.key, { task_type_ids: ids })} />
                </Field>
                <Button variant="ghost" size="icon" aria-label={`Remove drawing ${i + 1}`} onClick={() => setDrawings(drawings.filter((x) => x.key !== d.key))}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
          <Button variant="outline" size="sm" onClick={() => setDrawings([...drawings, { key: Date.now(), drawing_name: "", task_type_ids: [] }])}>
            <Plus /> Add drawing
          </Button>
        </FormSection>

        <div className="flex justify-end gap-2 border-t border-rule pt-6">
          <Button variant="outline" onClick={() => navigate("/purchase")}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" />}
            Create order
          </Button>
        </div>
      </form>
      <CompanyDialog open={companyOpen} onOpenChange={setCompanyOpen} />
    </Page>
  )
}
