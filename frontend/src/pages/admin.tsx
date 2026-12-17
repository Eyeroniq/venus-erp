import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, Page, PageHeader, Pill, SectionCard } from "@/components/common"
import { DataTable } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { useAuth } from "@/lib/auth"
import { useCreateTaskType, useDeleteTaskType, useProductionStats, useTaskTypes, useUserGroups, useUsers } from "@/lib/queries"

export default function AdminPage() {
  const { isAdmin } = useAuth()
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
      <PageHeader title="Admin Panel" description={isAdmin ? "Configure operations and review access groups." : "Read-only: only admins can change settings."} />
      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard
          className="lg:col-span-2"
          title="Task Types (Operations)"
          description="The machining operations drawings can require and tasks can be assigned for."
          actions={
            isAdmin && (
              <Button
                size="sm"
                onClick={() => {
                  setName("")
                  setDetails("")
                  setOpen(true)
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> Add task type
              </Button>
            )
          }
        >
          <DataTable
            rows={types.data}
            isLoading={types.isLoading}
            error={types.error}
            rowKey={(t) => String(t.task_type_id)}
            pageSize={20}
            columns={[
              { header: "#", cell: (t) => <span className="text-gray-500">{t.task_type_id}</span> },
              { header: "Name", cell: (t) => <span className="font-medium">{t.task_type_name}</span> },
              { header: "Details", cell: (t) => <span className="text-sm text-gray-600 dark:text-gray-300">{t.task_type_details ?? "—"}</span> },
              { header: "Tasks", cell: (t) => usage.get(t.task_type_name) ?? 0, className: "text-center" },
              {
                header: <span className="sr-only">Actions</span>,
                className: "text-right",
                cell: (t) =>
                  isAdmin && !usage.get(t.task_type_name) ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={async () => {
                        if (await confirm({ title: `Delete “${t.task_type_name}”?`, confirmLabel: "Delete", destructive: true })) del.mutate(t.task_type_id)
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  ) : null,
              },
            ]}
          />
        </SectionCard>
        <SectionCard title="User Groups" description="Access groups from the reference schema.">
          <div className="space-y-2">
            {groups.data?.map((g) => {
              const n = users.data?.filter((u) => u.user_group === g.id && u.is_active).length ?? 0
              return (
                <div key={g.id} className="flex items-center justify-between rounded-lg p-3 hover:bg-gray-50 dark:hover:bg-gray-800">
                  <span className="font-medium">{g.name}</span>
                  <Pill tone={n ? "blue" : "gray"}>
                    {n} member{n === 1 ? "" : "s"}
                  </Pill>
                </div>
              )
            })}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Admins can add employees and task types. Manage memberships in Human Resources.</p>
        </SectionCard>
      </div>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Add task type"
        submitLabel="Add task type"
        busy={create.isPending}
        onSubmit={() => create.mutate({ task_type_name: name, task_type_details: details || undefined }, { onSuccess: () => setOpen(false) })}
      >
        <Field label="Name *" htmlFor="tt-name">
          <Input id="tt-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Honing" />
        </Field>
        <Field label="Details" htmlFor="tt-details">
          <Input id="tt-details" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What this operation involves" />
        </Field>
      </FormDialog>
    </Page>
  )
}
