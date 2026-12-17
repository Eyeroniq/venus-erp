import { useState, type FormEvent } from "react"
import { Navigate, useNavigate } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormSection, Page, PageHeader } from "@/components/common"
import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth"
import { useCreateUser } from "@/lib/queries"
import { EmployeeFields, employeeFromUser, toUserInput } from "./employee-form"

export default function AddEmployeePage() {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const create = useCreateUser()
  const [form, setForm] = useState(employeeFromUser())

  if (!isAdmin) return <Navigate to="/hr" replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.user_group) return toast({ title: "Choose a group", description: "The group decides what this person can do.", variant: "destructive" })
    create.mutate(toUserInput(form, false), { onSuccess: () => navigate("/hr") })
  }

  return (
    <Page narrow>
      <PageHeader title="New employee" description="Creates a sign-in for the ERP. The employee ID (USR-###) is assigned when you save." />
      <form onSubmit={submit}>
        <FormSection title="Employee" description="Their name, sign-in and group. Workers can be assigned production tasks.">
          <EmployeeFields form={form} setForm={setForm} canManage />
        </FormSection>
        <div className="flex justify-end gap-2 border-t border-rule pt-6">
          <Button variant="outline" onClick={() => navigate("/hr")}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" />}
            Create employee
          </Button>
        </div>
      </form>
    </Page>
  )
}
