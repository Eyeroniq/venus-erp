import { useState, type FormEvent } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { Field, Page, PageHeader } from "@/components/common"
import { CompanyDialog, TaskTypePicker } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { fmtMoney, isoDate } from "@/lib/format"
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

  const [company, setCompany] = useState(params.get("company") ?? "")
  const [deadline, setDeadline] = useState<Date | undefined>()
  const [price, setPrice] = useState("")
  const [notes, setNotes] = useState("")
  const [drawings, setDrawings] = useState<DrawingRow[]>([{ key: 1, drawing_name: "", task_type_ids: [] }])
  const [companyOpen, setCompanyOpen] = useState(false)

  const updateRow = (key: number, patch: Partial<DrawingRow>) => setDrawings(drawings.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const fail = (description: string) => toast({ title: "Cannot create order", description, variant: "destructive" })
    if (!company) return fail("Please select a company")
    if (!deadline) return fail("Please pick a deadline")
    if (price === "" || Number(price) < 0) return fail("Enter the order value")
    const rows = drawings.filter((d) => d.drawing_name.trim())
    create.mutate(
      {
        company_id: company,
        deadline_date: isoDate(deadline),
        price: Number(price),
        notes: notes || null,
        drawings: rows.map((d) => ({ drawing_name: d.drawing_name.trim(), task_type_ids: d.task_type_ids })),
      },
      { onSuccess: (po) => navigate(`/purchase/${po.po_id}`) },
    )
  }

  return (
    <Page>
      <PageHeader title="Create Purchase Order" />
      <form onSubmit={submit}>
        <Card className="dashboard-card">
          <CardHeader>
            <CardTitle>New customer order</CardTitle>
            <CardDescription>Record a purchase order and the drawings (parts) it covers. IDs such as PO-007 are assigned automatically.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Field label="Company *">
                <div className="flex gap-2">
                  <Select value={company} onValueChange={setCompany}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select company" />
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
                  <Button type="button" variant="outline" size="icon" onClick={() => setCompanyOpen(true)} title="Add company">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </Field>
              <Field label="Deadline *">
                <DatePicker date={deadline} setDate={setDeadline} />
              </Field>
              <Field label="Order value (₹) *" htmlFor="price" hint={price ? fmtMoney(Number(price)) : undefined}>
                <Input id="price" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
              </Field>
            </div>

            <Field label="Notes" htmlFor="notes">
              <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery terms, special instructions…" />
            </Field>

            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <div>
                  <h3 className="text-lg font-medium">Drawings</h3>
                  <p className="text-sm text-muted-foreground">Each drawing is a part to manufacture, with the operations it needs.</p>
                </div>
                <Button type="button" size="sm" onClick={() => setDrawings([...drawings, { key: Date.now(), drawing_name: "", task_type_ids: [] }])}>
                  <Plus className="h-4 w-4 mr-1" /> Add drawing
                </Button>
              </div>
              <div className="border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">#</TableHead>
                      <TableHead className="w-[40%]">Drawing / part name</TableHead>
                      <TableHead>Operations required</TableHead>
                      <TableHead className="w-[50px]" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {drawings.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                          No drawings yet — you can also add them later from the order page.
                        </TableCell>
                      </TableRow>
                    ) : (
                      drawings.map((d, i) => (
                        <TableRow key={d.key}>
                          <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                          <TableCell>
                            <Input value={d.drawing_name} onChange={(e) => updateRow(d.key, { drawing_name: e.target.value })} placeholder="e.g. Gear Shaft 32T" />
                          </TableCell>
                          <TableCell>
                            <TaskTypePicker value={d.task_type_ids} onChange={(ids) => updateRow(d.key, { task_type_ids: ids })} />
                          </TableCell>
                          <TableCell>
                            <Button type="button" variant="ghost" size="icon" onClick={() => setDrawings(drawings.filter((x) => x.key !== d.key))}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between">
            <Button variant="outline" type="button" onClick={() => navigate("/purchase")}>
              Cancel
            </Button>
            <Button type="submit" className="btn-primary-gradient" disabled={create.isPending}>
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Purchase Order
            </Button>
          </CardFooter>
        </Card>
      </form>
      <CompanyDialog open={companyOpen} onOpenChange={setCompanyOpen} />
    </Page>
  )
}
