import { useEffect, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { Briefcase, MoreHorizontal, Pencil, Trash2, UserCheck, UserPlus, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Metric, Metrics, Nil, Page, PageHeader, Pill, type Tone } from "@/components/common"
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
          delete (body as { process_ids?: number[] }).process_ids
        }
        update.mutate({ id: user.user_id, ...body }, { onSuccess: onClose })
      }}
    >
      <EmployeeFields form={form} setForm={setForm} editing canManage={isAdmin} />
    </FormDialog>
  )
}

const GROUP_TONE: Record<string, Tone> = { Admin: "signal", Production: "info", Worker: "neutral", QA: "warning", Accounts: "neutral" }

function EmployeeTable({ users, isLoading, error, onRetry, emptyTitle }: { users?: User[]; isLoading: boolean; error: Error | null; onRetry: () => void; emptyTitle: string }) {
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
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper-3 text-sm font-medium text-ink-2">{initials(u.full_name ?? u.username)}</span>
          <div className="min-w-0">
            <div className="truncate font-medium">{u.full_name ?? u.username}</div>
            <div className="text-sm text-ink-3 tnum">
              {u.user_id} · {u.username}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: "Position",
      cell: (u) => (
        <div className="max-w-[240px]">
          <div>{u.position ?? <Nil>Not set</Nil>}</div>
          {u.process_names.length > 0 && (
            <div className="truncate text-sm text-ink-3" title={u.process_names.join(", ")}>
              Runs {u.process_names.map((n) => n.split(": ")[1]).join(", ")}
            </div>
          )}
        </div>
      ),
    },
    { header: "Group", cell: (u) => <Pill tone={GROUP_TONE[u.group_name] ?? "neutral"}>{u.group_name}</Pill> },
    {
      header: "Contact",
      cell: (u) => (
        <div>
          <div>{u.email ?? <Nil>No email</Nil>}</div>
          {u.phone_number && <div className="text-sm text-ink-3 tnum">{u.phone_number}</div>}
        </div>
      ),
    },
    { header: "Open tasks", numeric: true, cell: (u) => <span className="tnum">{u.open_tasks}</span> },
    { header: "Last sign in", cell: (u) => <span className="whitespace-nowrap text-sm text-ink-3">{fmtDateTime(u.last_login)}</span> },
    { header: "Account", cell: (u) => (u.is_active ? <Pill tone="success">Active</Pill> : <Pill tone="neutral">Deactivated</Pill>) },
    {
      header: <span className="sr-only">Actions</span>,
      className: "w-10",
      cell: (u) =>
        isAdmin || u.user_id === me?.user_id ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.full_name ?? u.username}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => setEditing(u)}>
                <Pencil /> Edit employee
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate(`/worker?user=${u.user_id}`)}>
                <Briefcase /> View tasks
              </DropdownMenuItem>
              {isAdmin && u.user_id !== me?.user_id && (
                <>
                  <DropdownMenuItem onClick={() => update.mutate({ id: u.user_id, is_active: !u.is_active })}>
                    {u.is_active ? <UserX /> : <UserCheck />}
                    {u.is_active ? "Deactivate" : "Reactivate"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger focus:text-danger"
                    onClick={async () => {
                      if (
                        await confirm({
                          title: `Delete ${u.full_name ?? u.username}?`,
                          description: "Employees with task history cannot be deleted. Deactivate them instead.",
                          confirmLabel: "Delete employee",
                          destructive: true,
                        })
                      )
                        del.mutate(u.user_id)
                    }}
                  >
                    <Trash2 /> Delete employee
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
        onRetry={onRetry}
        searchText={(u) => `${u.user_id} ${u.username} ${u.full_name ?? ""} ${u.position ?? ""} ${u.group_name} ${u.email ?? ""}`}
        searchPlaceholder="Filter by name, role or ID"
        searchParam="q"
        rowClassName={(u) => (u.is_active ? undefined : "text-ink-3")}
        empty={emptyTitle}
      />
      <EditEmployeeDialog user={editing} onClose={() => setEditing(null)} />
    </>
  )
}

export default function HRPage() {
  const { isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "all"
  const q = useUsers()
  const users = q.data
  const active = users?.filter((u) => u.is_active) ?? []
  const workers = active.filter((u) => u.group_name === "Worker")
  const busy = workers.filter((u) => u.open_tasks > 0).length
  const openTasks = active.reduce((s, u) => s + u.open_tasks, 0)
  const loading = q.isLoading

  return (
    <Page>
      <PageHeader
        title="Employees"
        description="Everyone with an ERP account, their role and their current workload."
        actions={
          isAdmin && (
            <Button asChild>
              <Link to="/hr/add-employee">
                <UserPlus /> New employee
              </Link>
            </Button>
          )
        }
      />
      <Metrics>
        <Metric label="Active accounts" loading={loading} value={active.length} context={users && `${users.length - active.length} deactivated`} />
        <Metric label="Shop-floor workers" loading={loading} value={workers.length} context={`${busy} with open tasks`} to="/hr?tab=workers" />
        <Metric label="Open tasks" loading={loading} value={openTasks} context={workers.length ? `${(openTasks / workers.length).toFixed(1)} per worker` : undefined} />
        <Metric label="Groups" loading={loading} value={new Set(active.map((u) => u.group_name)).size} context="Admin, production, worker, QA, accounts" />
      </Metrics>
      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="all">Everyone</TabsTrigger>
          <TabsTrigger value="workers">Workers</TabsTrigger>
          <TabsTrigger value="inactive">Deactivated</TabsTrigger>
        </TabsList>
        <TabsContent value="all">
          <EmployeeTable users={users} isLoading={loading} error={q.error} onRetry={() => q.refetch()} emptyTitle="No employees yet" />
        </TabsContent>
        <TabsContent value="workers">
          <EmployeeTable users={users?.filter((u) => u.group_name === "Worker" && u.is_active)} isLoading={loading} error={q.error} onRetry={() => q.refetch()} emptyTitle="No active workers" />
        </TabsContent>
        <TabsContent value="inactive">
          <EmployeeTable users={users?.filter((u) => !u.is_active)} isLoading={loading} error={q.error} onRetry={() => q.refetch()} emptyTitle="No deactivated accounts" />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
