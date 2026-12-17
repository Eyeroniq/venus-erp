import { useSearchParams } from "react-router-dom"
import { isToday, parseISO } from "date-fns"
import { AlertTriangle, CheckCircle, FileCheck, ShieldCheck } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Page, PageHeader, SectionCard, StatCard, StatGrid } from "@/components/common"
import { TasksTable } from "@/components/tasks-table"
import { useAuth } from "@/lib/auth"
import { useTasks, useUsers } from "@/lib/queries"

export default function WorkerPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const viewing = params.get("user") ?? user?.user_id ?? ""
  const isSelf = viewing === user?.user_id
  const { data: users = [] } = useUsers(true)
  const { data: tasks, isLoading, error } = useTasks(isSelf ? { mine: true } : { user_id: viewing })
  const person = users.find((u) => u.user_id === viewing)

  const open = tasks?.filter((t) => !t.status) ?? []
  const done = tasks?.filter((t) => t.status) ?? []
  const overdue = open.filter((t) => t.is_overdue)
  const dueToday = open.filter((t) => isToday(parseISO(t.due_date)))
  const doneToday = done.filter((t) => t.completed_at && isToday(parseISO(t.completed_at)))
  const qaPassed = done.filter((t) => t.qa_status).length

  return (
    <Page>
      <PageHeader
        title={isSelf ? "Worker Dashboard" : `Tasks · ${person?.full_name ?? person?.username ?? viewing}`}
        description={isSelf ? "Your assigned production tasks." : `${person?.position ?? ""}`}
        actions={
          <Select value={viewing} onValueChange={(v) => setParams(v === user?.user_id ? {} : { user: v }, { replace: true })}>
            <SelectTrigger className="w-[240px] bg-white dark:bg-gray-800">
              <SelectValue placeholder="Select employee" />
            </SelectTrigger>
            <SelectContent>
              {user && <SelectItem value={user.user_id}>My tasks</SelectItem>}
              {users
                .filter((u) => u.user_id !== user?.user_id)
                .map((u) => (
                  <SelectItem key={u.user_id} value={u.user_id}>
                    {u.full_name ?? u.username} ({u.open_tasks} open)
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        }
      />
      <StatGrid>
        <StatCard color="blue" icon={FileCheck} title="Open Tasks" loading={isLoading} value={open.length} hint={`${dueToday.length} due today`} />
        <StatCard color="green" icon={CheckCircle} title="Completed Today" loading={isLoading} value={doneToday.length} hint={`${done.length} completed in total`} />
        <StatCard
          color="purple"
          icon={ShieldCheck}
          title="Quality Score"
          loading={isLoading}
          value={done.length ? `${Math.round((qaPassed / done.length) * 100)}%` : "—"}
          hint={`${qaPassed} of ${done.length} passed QA`}
        />
        <StatCard color="amber" icon={AlertTriangle} title="Overdue" loading={isLoading} value={overdue.length} hint={overdue.length ? "Past due date" : "All on schedule"} />
      </StatGrid>
      <Tabs defaultValue="open" className="space-y-6">
        <TabsList className="tabs-enhanced">
          <TabsTrigger value="open">Open Tasks</TabsTrigger>
          <TabsTrigger value="done">Completed</TabsTrigger>
        </TabsList>
        <TabsContent value="open">
          <SectionCard title="Assigned Tasks" description="Mark a task complete when the operation is finished; QA will inspect it.">
            <TasksTable tasks={open} isLoading={isLoading} error={error} mode="worker" hideAssignee empty="No open tasks 🎉" />
          </SectionCard>
        </TabsContent>
        <TabsContent value="done">
          <SectionCard title="Completed Tasks" description="Finished work and its inspection result.">
            <TasksTable tasks={done} isLoading={isLoading} error={error} mode="worker" hideAssignee empty="Nothing completed yet" />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </Page>
  )
}
