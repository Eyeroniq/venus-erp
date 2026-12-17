import { useMemo, useState } from "react"
import { addDays, differenceInCalendarDays, format, isSameDay, max as maxDate, min as minDate, parseISO, startOfWeek } from "date-fns"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Loading } from "@/components/common"
import { useTasks } from "@/lib/queries"
import type { Task } from "@/lib/types"
import { cn } from "@/lib/utils"

type BarStatus = "completed" | "in-progress" | "overdue" | "awaiting-qa"

const BAR_CLASSES: Record<BarStatus, string> = {
  completed:
    "bg-gradient-to-r from-green-100 to-green-200 border-green-300 text-green-800 dark:from-green-900/40 dark:to-green-800/40 dark:border-green-700 dark:text-green-300",
  "awaiting-qa":
    "bg-gradient-to-r from-purple-100 to-purple-200 border-purple-300 text-purple-800 dark:from-purple-900/40 dark:to-purple-800/40 dark:border-purple-700 dark:text-purple-300",
  "in-progress":
    "bg-gradient-to-r from-blue-100 to-blue-200 border-blue-300 text-blue-800 dark:from-blue-900/40 dark:to-blue-800/40 dark:border-blue-700 dark:text-blue-300",
  overdue:
    "bg-gradient-to-r from-red-100 to-red-200 border-red-300 text-red-800 dark:from-red-900/40 dark:to-red-800/40 dark:border-red-700 dark:text-red-300",
}
const LABEL: Record<BarStatus, string> = { completed: "Done", "awaiting-qa": "QA", "in-progress": "Active", overdue: "Late" }

interface Bar {
  task: Task
  start: number // day index 0..6
  span: number
  status: BarStatus
  lane: number
}

const statusOf = (t: Task): BarStatus => (t.status ? (t.qa_status ? "completed" : "awaiting-qa") : t.is_overdue ? "overdue" : "in-progress")

export function ProductionSchedule() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }))
  const { data: tasks, isLoading } = useTasks()
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const weekEnd = days[6]
  const today = new Date()

  const rows = useMemo(() => {
    const byCenter = new Map<string, Bar[]>()
    for (const t of tasks ?? []) {
      const begin = parseISO(t.created_at)
      // open overdue tasks stay on the board until today
      const finish = t.completed_at ? parseISO(t.completed_at) : t.is_overdue ? maxDate([parseISO(t.due_date), today]) : parseISO(t.due_date)
      if (finish < weekStart || begin > addDays(weekEnd, 1)) continue
      const s = differenceInCalendarDays(maxDate([begin, weekStart]), weekStart)
      const e = differenceInCalendarDays(minDate([finish, weekEnd]), weekStart)
      const bars = byCenter.get(t.task_type_name) ?? []
      bars.push({ task: t, start: s, span: Math.max(1, e - s + 1), status: statusOf(t), lane: 0 })
      byCenter.set(t.task_type_name, bars)
    }
    // stack overlapping bars into lanes
    return [...byCenter.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([center, bars]) => {
        bars.sort((a, b) => a.start - b.start || b.span - a.span)
        const laneEnds: number[] = []
        for (const b of bars) {
          let lane = laneEnds.findIndex((end) => end < b.start)
          if (lane === -1) lane = laneEnds.length
          laneEnds[lane] = b.start + b.span - 1
          b.lane = lane
        }
        return { center, bars, lanes: laneEnds.length }
      })
  }, [tasks, weekStart]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Previous week">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}>
          This week
        </Button>
        <Button variant="outline" size="icon" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Next week">
          <ChevronRight className="h-4 w-4" />
        </Button>
        <span className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          {format(weekStart, "dd MMM")} – {format(weekEnd, "dd MMM yyyy")}
        </span>
        <div className="ml-auto flex flex-wrap gap-3 text-xs">
          {(Object.keys(BAR_CLASSES) as BarStatus[]).map((s) => (
            <span key={s} className="flex items-center gap-1">
              <span className={cn("inline-block h-3 w-3 rounded border", BAR_CLASSES[s])} />
              {s === "completed" ? "QA passed" : s === "awaiting-qa" ? "Awaiting QA" : s === "overdue" ? "Overdue" : "In progress"}
            </span>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty>No tasks scheduled this week</Empty>
      ) : (
        <div className="w-full overflow-x-auto">
          <div className="min-w-[900px]">
            <div className="grid grid-cols-8 gap-2 mb-3">
              <div className="font-medium text-gray-800 dark:text-white">Work Center</div>
              {days.map((d) => (
                <div
                  key={d.toISOString()}
                  className={cn("text-center text-sm font-medium text-gray-800 dark:text-white rounded-md py-1", isSameDay(d, today) && "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200")}
                >
                  {format(d, "EEE")}
                  <div className="text-xs font-normal text-gray-500">{format(d, "dd MMM")}</div>
                </div>
              ))}
            </div>
            <div className="space-y-3">
              {rows.map(({ center, bars, lanes }) => (
                <div key={center} className="grid grid-cols-8 gap-2">
                  <div className="py-2 text-sm font-medium text-gray-800 dark:text-white">
                    {center}
                    <div className="text-xs font-normal text-gray-500">{bars.length} task{bars.length === 1 ? "" : "s"}</div>
                  </div>
                  <div
                    className="col-span-7 relative bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700"
                    style={{ height: lanes * 56 + 8 }}
                  >
                    {bars.map((b) => (
                      <div
                        key={b.task.task_id}
                        title={`${b.task.task_id} · ${b.task.drawing_name} (${b.task.po_id})\n${b.task.user_full_name ?? b.task.username} · due ${b.task.due_date}`}
                        className={cn("absolute rounded-md border px-2 py-1 flex flex-col justify-center text-xs shadow-sm overflow-hidden", BAR_CLASSES[b.status])}
                        style={{
                          left: `calc(${(b.start / 7) * 100}% + 2px)`,
                          width: `calc(${(b.span / 7) * 100}% - 4px)`,
                          top: 4 + b.lane * 56,
                          height: 52,
                        }}
                      >
                        <div className="font-medium truncate">{b.task.drawing_name}</div>
                        <div className="flex items-center gap-1">
                          <span className="truncate">
                            {b.task.task_id} · {b.task.user_full_name?.split(" ")[0] ?? b.task.username}
                          </span>
                          <span className="ml-auto shrink-0 rounded bg-white/60 px-1 text-[10px] font-semibold dark:bg-black/20">{LABEL[b.status]}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
