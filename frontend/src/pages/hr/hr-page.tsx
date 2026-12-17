import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Briefcase, FileEdit, MoreHorizontal, Trash2, UserCheck, UserPlus, UserX, Users } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Page, PageHeader, Pill, SectionCard, StatCard, StatGrid } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { useAuth } from "@/lib/auth"
import { fmtDateTime, initials } from "@/lib/format"
import { useDeleteUser, useUpdateUser, useUsers } from "@/lib/queries"
import type { User } from "@/lib/types"
import { EmployeeFields, employeeFromUser, toUserInput, type EmployeeFormState } from "./employee-form"

function EditEmployeeDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const { isAdmin } = useAuth()
  const update = useUpdateUser()
  const [form, setForm] = useState<EmployeeFormState>(employeeFromUser(user))
  useEffect(() => setForm(employeeFromUser(user)), [user])
  return (
    <FormDialog
      open={!!user}
      onOpenChange={(o) => !o && onClose()}
      title={`Edit ${user?.full_name ?? user?.username}`}
      submitLabel="Save changes"
      busy={update.isPending}
      wide
      onSubmit={() => {
        if (!user) return
        const body = toUserInput(form, true)
        if (!isAdmin) {
          delete body.user_group
          delete body.is_active
        }
        update.mutate({ id: user.user_id, ...body }, { onSuccess: onClose })
      }}
    >
      <EmployeeFields form={form} setForm={setForm} editing canManage={isAdmin} />
    </FormDialog>
  )
}

const GROUP_TONE: Record<string, "purple" | "blue" | "green" | "amber" | "gray"> = {
  Admin: "purple",
  Production: "blue",
  Worker: "green",
  QA: "amber",
  Accounts: "gray",
}

function EmployeeTable({ users, isLoading, error }: { users?: User[]; isLoading: boolean; error: Error | null }) {
  const { user: me, isAdmin } = useAuth()
  const update = useUpdateUser()
  const del = useDeleteUser()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [editing, setEditing] = useState<User | null>(null)

  const columns: Column<User>[] = [
    {
      header: "Employee",
      cell: (u) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 border-2 border-white shadow-md dark:border-gray-700">
            <AvatarFallback className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">{initials(u.full_name ?? u.username)}</AvatarFallback>
          </Avatar>
          <div>
            <div className="font-medium text-gray-800 dark:text-white">{u.full_name ?? u.username}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">
              {u.user_id} · @{u.username}
            </div>
          </div>
        </div>
      ),
    },
    { header: "Position", cell: (u) => <span className="font-medium text-gray-700 dark:text-gray-300">{u.position ?? "—"}</span> },
    { header: "Department", cell: (u) => <Pill tone={GROUP_TONE[u.group_name] ?? "gray"}>{u.group_name}</Pill> },
    {
      header: "Contact",
      cell: (u) => (
        <div className="text-sm">
          <div className="text-gray-700 dark:text-gray-300">{u.email ?? "—"}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{u.phone_number}</div>
        </div>
      ),
    },
    { header: "Open Tasks", cell: (u) => <span className="font-medium">{u.open_tasks}</span>, className: "text-center" },
    { header: "Last Login", cell: (u) => <span className="text-xs text-gray-500">{u.last_login ? fmtDateTime(u.last_login) : "Never"}</span> },
    { header: "Status", cell: (u) => <Pill tone={u.is_active ? "green" : "amber"}>{u.is_active ? "Active" : "Inactive"}</Pill> },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (u) =>
        isAdmin || u.user_id === me?.user_id ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <MoreHorizontal className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[180px]">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => setEditing(u)}>
                <FileEdit className="mr-2 h-4 w-4 text-amber-500" /> Edit employee
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate(`/worker?user=${u.user_id}`)}>
                <Briefcase className="mr-2 h-4 w-4 text-blue-500" /> View tasks
              </DropdownMenuItem>
              {isAdmin && u.user_id !== me?.user_id && (
                <>
                  <DropdownMenuItem onClick={() => update.mutate({ id: u.user_id, is_active: !u.is_active })}>
                    {u.is_active ? <UserX className="mr-2 h-4 w-4 text-purple-500" /> : <UserCheck className="mr-2 h-4 w-4 text-green-500" />}
                    {u.is_active ? "Deactivate" : "Reactivate"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-600 dark:text-red-400"
                    onClick={async () => {
                      if (
                        await confirm({
                          title: `Delete ${u.full_name ?? u.username}?`,
                          description: "Employees with task history cannot be deleted; deactivate them instead.",
                          confirmLabel: "Delete employee",
                          destructive: true,
                        })
                      )
                        del.mutate(u.user_id)
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete employee
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    },
  ]

  return (
    <>
      <DataTable
        rows={users}
        columns={columns}
        rowKey={(u) => u.user_id}
        isLoading={isLoading}
        error={error}
        searchText={(u) => `${u.user_id} ${u.username} ${u.full_name ?? ""} ${u.position ?? ""} ${u.group_name} ${u.email ?? ""}`}
        searchPlaceholder="Search employees…"
        rowClassName={(u) => (u.is_active ? undefined : "opacity-60")}
      />
      <EditEmployeeDialog user={editing} onClose={() => setEditing(null)} />
    </>
  )
}

export default function HRPage() {
  const { isAdmin } = useAuth()
  const { data: users, isLoading, error } = useUsers()
  const active = users?.filter((u) => u.is_active) ?? []
  const workers = active.filter((u) => u.group_name === "Worker")
  const busy = workers.filter((u) => u.open_tasks > 0).length
  const openTasks = active.reduce((s, u) => s + u.open_tasks, 0)
  const groups = new Set(active.map((u) => u.group_name)).size

  return (
    <Page>
      <PageHeader
        title="Human Resources"
        actions={
          isAdmin && (
            <Button className="btn-primary-gradient" asChild>
              <Link to="/hr/add-employee">
                <UserPlus className="mr-2 h-4 w-4" /> Add Employee
              </Link>
            </Button>
          )
        }
      />
      <StatGrid>
        <StatCard color="purple" icon={Users} title="Total Employees" loading={isLoading} value={users?.length} hint={`${active.length} active accounts`} />
        <StatCard color="green" icon={UserCheck} title="Shop-floor Workers" loading={isLoading} value={workers.length} hint={`${busy} with open tasks`} />
        <StatCard color="blue" icon={Briefcase} title="Open Tasks" loading={isLoading} value={openTasks} hint={workers.length ? `${(openTasks / Math.max(1, workers.length)).toFixed(1)} per worker` : undefined} />
        <StatCard color="amber" icon={Users} title="Departments" loading={isLoading} value={groups} hint="Admin, Production, Worker, QA, Accounts" />
      </StatGrid>
      <Tabs defaultValue="all" className="space-y-6">
        <TabsList className="tabs-enhanced">
          <TabsTrigger value="all">Employees</TabsTrigger>
          <TabsTrigger value="workers">Workers</TabsTrigger>
          <TabsTrigger value="inactive">Inactive</TabsTrigger>
        </TabsList>
        <TabsContent value="all">
          <SectionCard title="Employee Directory" description="View and manage all employees in the system.">
            <EmployeeTable users={users} isLoading={isLoading} error={error} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="workers">
          <SectionCard title="Workers" description="Shop-floor operators and their current workload.">
            <EmployeeTable users={users?.filter((u) => u.group_name === "Worker" && u.is_active)} isLoading={isLoading} error={error} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="inactive">
          <SectionCard title="Inactive Employees" description="Deactivated accounts cannot sign in or receive tasks.">
            <EmployeeTable users={users?.filter((u) => !u.is_active)} isLoading={isLoading} error={error} />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </Page>
  )
}
