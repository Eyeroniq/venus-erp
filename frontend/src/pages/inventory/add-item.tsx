import type { FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormSection, Page, PageHeader } from "@/components/common"
import { toast } from "@/hooks/use-toast"
import { useCreateInventory } from "@/lib/queries"
import { InventoryFields, toInput, useInventoryForm } from "./inventory-form"

export default function AddInventoryItemPage() {
  const navigate = useNavigate()
  const create = useCreateInventory()
  const [form, setForm] = useInventoryForm()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const body = toInput(form)
    if (typeof body === "string") {
      toast({ title: "The item was not added", description: body, variant: "destructive" })
      document.getElementById("item-name")?.focus()
      return
    }
    create.mutate(body, { onSuccess: () => navigate("/inventory") })
  }

  return (
    <Page narrow>
      <PageHeader title="New inventory item" description="A material, tool or part you keep in stock. Its ID (MAT-###) is assigned when you save." />
      <form onSubmit={submit} noValidate>
        <FormSection title="Item" description="What it is, how it is counted, and where it is kept. Stock below the reorder level shows up as an alert.">
          <InventoryFields form={form} setForm={setForm} />
        </FormSection>
        <div className="flex justify-end gap-2 border-t border-rule pt-6">
          <Button variant="outline" onClick={() => navigate("/inventory")}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" />}
            Add item
          </Button>
        </div>
      </form>
    </Page>
  )
}
