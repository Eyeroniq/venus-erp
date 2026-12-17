import { useState, type FormEvent } from "react"
import { Navigate, useNavigate } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Page, PageHeader } from "@/components/common"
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
    if (!form.user_group) return toast({ title: "Select a department / role", variant: "destructive" })
    create.mutate(toUserInput(form, false), { onSuccess: () => navigate("/hr") })
  }

  return (
    <Page>
      <PageHeader title="Add Employee" />
      <form onSubmit={submit}>
        <Card className="dashboard-card">
          <CardHeader>
            <CardTitle>New employee</CardTitle>
            <CardDescription>Creates a login for the ERP. The employee ID (USR-###) is assigned automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmployeeFields form={form} setForm={setForm} canManage />
          </CardContent>
          <CardFooter className="flex justify-between">
            <Button variant="outline" type="button" onClick={() => navigate("/hr")}>
              Cancel
            </Button>
            <Button type="submit" className="btn-primary-gradient" disabled={create.isPending}>
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Employee
            </Button>
          </CardFooter>
        </Card>
      </form>
    </Page>
  )
}
