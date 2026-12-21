import { useSearchParams } from "react-router-dom"
import { isToday, parseISO } from "date-fns"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Metric, Metrics, Page, PageHeader } from "@/components/common"
import { TasksTable } from "@/components/tasks-table"
import { useAuth } from "@/lib/auth"
import { useTasks, useUsers } from "@/lib/queries"

export default function WorkerPage() {
  const { user, can } = useAuth()
  const [params, setParams] = useSearchParams()
  const canSeeOthers = can("employees.view") && can("production.view")
  const viewing = (canSeeOthers && params.get("user")) || user?.user_id || ""
  const tab = params.get("tab") ?? "open"
  const isSelf = viewing === user?.user_id
  const { data: users = [] } = useUsers(true, canSeeOthers)
  const q = useTasks(isSelf ? { mine: true } : { user_id: viewing })
  const tasks = q.data
  const person = isSelf ? user : users.find((u) => u.user_id === viewing)

  const open = tasks?.filter((t) => !t.status)
  const done = tasks?.filter((t) => t.status)
  const overdue = open?.filter((t) => t.is_overdue) ?? []
  const dueToday = open?.filter((t) => isToday(parseISO(t.due_date))) ?? []
  const doneToday = done?.filter((t) => t.completed_at && isToday(parseISO(t.completed_at))) ?? []
  const qaPassed = done?.filter((t) => t.qa_status).length ?? 0

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <Page>
      <PageHeader
        title={isSelf ? "My work" : (person?.full_name ?? person?.username ?? viewing)}
        description={isSelf ? "Your production tasks. Mark each one done when the operation is finished and QA will inspect it." : `${person?.position ?? person?.group_name ?? ""}. Tasks assigned to them.`}
        actions={
          canSeeOthers && (
          <Select value={viewing} onValueChange={(v) => setParam("user", v === user?.user_id ? null : v)}>
            <SelectTrigger className="w-[260px]" aria-label="Show tasks for">
              <SelectValue placeholder="Choose a person" />
            </SelectTrigger>
            <SelectContent>
              {user && <SelectItem value={user.user_id}>My tasks</SelectItem>}
              {users
                .filter((u) => u.user_id !== user?.user_id)
                .map((u) => (
                  <SelectItem key={u.user_id} value={u.user_id}>
                    {u.full_name ?? u.username}, {u.open_tasks} open
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          )
        }
      />
      <Metrics>
        <Metric label="Open tasks" loading={q.isLoading} value={open?.length} context={`${dueToday.length} due today`} />
        <Metric
          label="Overdue"
          loading={q.isLoading}
          value={overdue.length}
          context={overdue.length ? "Past their due date" : "All on schedule"}
          tone={overdue.length ? "danger" : undefined}
        />
        <Metric label="Done today" loading={q.isLoading} value={doneToday.length} context={`${done?.length ?? 0} done in total`} />
        <Metric
          label="Passed QA"
          loading={q.isLoading}
          value={done?.length ? `${Math.round((qaPassed / done.length) * 100)}%` : "No data"}
          context={`${qaPassed} of ${done?.length ?? 0} finished tasks`}
        />
      </Metrics>
      <Tabs value={tab} onValueChange={(t) => setParam("tab", t === "open" ? null : t)}>
        <TabsList>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="done">Done</TabsTrigger>
        </TabsList>
        <TabsContent value="open">
          <TasksTable
            tasks={open}
            isLoading={q.isLoading}
            error={q.error}
            onRetry={() => q.refetch()}
            mode="worker"
            hideAssignee
            empty={{ title: "No open tasks", description: isSelf ? "New tasks appear here when a supervisor assigns them to you." : "Nothing is assigned right now." }}
          />
        </TabsContent>
        <TabsContent value="done">
          <TasksTable
            tasks={done}
            isLoading={q.isLoading}
            error={q.error}
            onRetry={() => q.refetch()}
            mode="worker"
            hideAssignee
            empty={{ title: "Nothing done yet", description: "Finished tasks and their inspection result are listed here." }}
          />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
