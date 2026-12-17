import { useState } from "react"
import { Link } from "react-router-dom"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, Loading, Nil, Page, PageHeader, Section } from "@/components/common"
import { DataTable } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { useAuth } from "@/lib/auth"
import { useCreateTaskType, useDeleteTaskType, useProductionStats, useTaskTypes, useUserGroups, useUsers } from "@/lib/queries"

export default function AdminPage() {
  const { can } = useAuth()
  const isAdmin = can("settings.manage")
  const types = useTaskTypes()
  const groups = useUserGroups()
  const users = useUsers()
  const stats = useProductionStats()
  const create = useCreateTaskType()
  const del = useDeleteTaskType()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [details, setDetails] = useState("")

  const usage = new Map(stats.data?.tasks_by_type.map((t) => [t.task_type_name, t.open + t.done]))

  return (
    <Page>
      <PageHeader title="Settings" description={isAdmin ? "Operations the shop can perform and the groups people belong to." : "Read only. Ask an admin to change these settings."} />
      <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Section
          title="Operations"
          description="The machining steps a drawing can require. Each one is a work center on the schedule."
          actions={
            isAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setName("")
                  setDetails("")
                  setOpen(true)
                }}
              >
                <Plus /> Add operation
              </Button>
            )
          }
        >
          <DataTable
            rows={types.data}
            isLoading={types.isLoading}
            error={types.error}
            onRetry={() => types.refetch()}
            rowKey={(t) => String(t.task_type_id)}
            pageSize={20}
            empty={{ title: "No operations defined", description: "Add the operations your shop performs, such as turning or milling." }}
            columns={[
              { header: "Operation", cell: (t) => <span className="font-medium">{t.task_type_name}</span> },
              { header: "Description", cell: (t) => <span className="text-ink-2">{t.task_type_details ?? <Nil>No description</Nil>}</span> },
              { header: "Tasks", numeric: true, cell: (t) => <span className="tnum">{usage.get(t.task_type_name) ?? 0}</span> },
              {
                header: <span className="sr-only">Actions</span>,
                className: "w-10",
                cell: (t) =>
                  isAdmin && !usage.get(t.task_type_name) ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${t.task_type_name}`}
                      onClick={async () => {
                        if (await confirm({ title: `Delete ${t.task_type_name}?`, description: "It is not used by any task, so nothing else changes.", confirmLabel: "Delete operation", destructive: true }))
                          del.mutate(t.task_type_id)
                      }}
                    >
                      <Trash2 />
                    </Button>
                  ) : null,
              },
            ]}
          />
        </Section>

        <Section title="Groups" description="Groups decide what each person can do.">
          {groups.isLoading ? (
            <Loading rows={5} />
          ) : (
            <ul className="divide-y divide-rule border-y border-rule">
              {groups.data?.map((g) => {
                const n = users.data?.filter((u) => u.user_group === g.id && u.is_active).length ?? 0
                return (
                  <li key={g.id} className="flex items-center justify-between py-2.5">
                    <span className="font-medium">{g.name}</span>
                    <span className="text-sm text-ink-3 tnum">
                      {n} {n === 1 ? "person" : "people"}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="text-base text-ink-3">
            Change someone's group from{" "}
            <Link to="/hr" className="text-foreground underline underline-offset-2">
              Employees
            </Link>
            .
          </p>
        </Section>
      </div>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Add operation"
        submitLabel="Add operation"
        busy={create.isPending}
        onSubmit={() => create.mutate({ task_type_name: name, task_type_details: details || undefined }, { onSuccess: () => setOpen(false) })}
      >
        <Field label="Name" required htmlFor="tt-name">
          <Input id="tt-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Honing" />
        </Field>
        <Field label="Description" htmlFor="tt-details">
          <Input id="tt-details" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Finishing bores to size and surface finish" />
        </Field>
      </FormDialog>
    </Page>
  )
}
