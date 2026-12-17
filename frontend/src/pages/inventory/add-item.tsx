import type { FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Page, PageHeader } from "@/components/common"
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
    if (typeof body === "string") return toast({ title: "Check the form", description: body, variant: "destructive" })
    create.mutate(body, { onSuccess: () => navigate("/inventory") })
  }

  return (
    <Page>
      <PageHeader title="Add Inventory Item" />
      <form onSubmit={submit}>
        <Card className="dashboard-card">
          <CardHeader>
            <CardTitle>Add Inventory Item</CardTitle>
            <CardDescription>Add a new material, tool or product. Its ID (MAT-###) is assigned automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            <InventoryFields form={form} setForm={setForm} />
          </CardContent>
          <CardFooter className="flex justify-between">
            <Button variant="outline" type="button" onClick={() => navigate("/inventory")}>
              Cancel
            </Button>
            <Button type="submit" className="btn-primary-gradient" disabled={create.isPending}>
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Inventory Item
            </Button>
          </CardFooter>
        </Card>
      </form>
    </Page>
  )
}
