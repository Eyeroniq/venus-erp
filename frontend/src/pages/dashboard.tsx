import { Link } from "react-router-dom"
import { format, parseISO } from "date-fns"
import { CalendarDays, IndianRupee, LineChart as LineChartIcon, Package, ShoppingCart, Users } from "lucide-react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Empty, ErrorState, Loading, Page, PageHeader, Pill, SectionCard, StatCard, StatGrid, issueStatusTone, severityTone } from "@/components/common"
import { api } from "@/lib/api"
import { fmtCompact, fmtDate, fmtMoney, fmtNumber } from "@/lib/format"
import { useOverview, useProductionStats } from "@/lib/queries"
import type { PurchaseOrder } from "@/lib/types"
import { cn } from "@/lib/utils"

function urgency(days: number) {
  if (days < 0) return { label: "Overdue", color: "red" }
  if (days <= 3) return { label: "High", color: "red" }
  if (days <= 7) return { label: "Medium", color: "amber" }
  return { label: "Low", color: "green" }
}
const URGENCY_CLASSES: Record<string, { bg: string; text: string }> = {
  red: { bg: "bg-red-100 dark:bg-red-900/30", text: "text-red-600 dark:text-red-400" },
  amber: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-600 dark:text-amber-400" },
  green: { bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-600 dark:text-green-400" },
}

const tooltipStyle = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--popover-foreground))",
  },
  labelStyle: { color: "hsl(var(--popover-foreground))", fontWeight: 600 },
  cursor: { fill: "hsl(var(--muted))", opacity: 0.4 },
}

async function downloadOrdersCsv() {
  const orders = await api.get<PurchaseOrder[]>("/api/purchase-orders")
  const header = ["PO", "Company", "Deadline", "Value", "Status", "Drawings", "Dispatched", "Tasks done", "Tasks total", "Progress %"]
  const lines = orders.map((o) =>
    [o.po_id, o.company_name, o.deadline_date, o.price, o.status ? "Completed" : "Open", o.drawing_count, o.dispatched_count, o.task_done, o.task_total, o.progress]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(","),
  )
  const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = `purchase-orders-${format(new Date(), "yyyy-MM-dd")}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function DashboardPage() {
  const { data, isLoading, error } = useOverview()
  const production = useProductionStats()

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        actions={
          <Button className="btn-primary-gradient" onClick={downloadOrdersCsv}>
            <LineChartIcon className="mr-2 h-4 w-4" />
            Download Report
          </Button>
        }
      />

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="tabs-enhanced">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          {error && <ErrorState error={error} />}
          <StatGrid>
            <StatCard
              color="blue"
              icon={IndianRupee}
              title="Total Order Value"
              loading={isLoading}
              value={data && fmtMoney(data.total_order_value)}
              hint={data && `${fmtMoney(data.order_value_this_month)} booked this month`}
            />
            <StatCard
              color="purple"
              icon={Package}
              title="Inventory Items"
              loading={isLoading}
              value={data && fmtNumber(data.inventory_items)}
              hint={data && `${data.low_stock_count} need reordering · stock worth ${fmtCompact(data.stock_value)}`}
            />
            <StatCard
              color="amber"
              icon={ShoppingCart}
              title="Active Orders"
              loading={isLoading}
              value={data?.active_orders}
              hint={data && (data.overdue_orders ? `${data.overdue_orders} past deadline` : "None past deadline")}
            />
            <StatCard
              color="green"
              icon={Users}
              title="Active Employees"
              loading={isLoading}
              value={data?.active_employees}
              hint={data && `${data.total_employees} accounts in total`}
            />
          </StatGrid>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
            <SectionCard className="lg:col-span-4" title="Production Overview" description="Tasks created and completed over the last 14 days.">
              {isLoading ? (
                <Loading />
              ) : (
                <div className="h-[300px] w-full">
                  <ResponsiveContainer>
                    <AreaChart data={data?.production_trend ?? []} margin={{ left: -20, right: 8, top: 8 }}>
                      <defs>
                        <linearGradient id="gDone" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gNew" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                      <XAxis dataKey="date" tickFormatter={(d) => format(parseISO(d), "dd MMM")} tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip {...tooltipStyle} cursor={{ stroke: "hsl(var(--border))" }} labelFormatter={(d) => fmtDate(String(d))} />
                      <Legend />
                      <Area type="monotone" dataKey="created" name="Tasks created" stroke="#3b82f6" fill="url(#gNew)" strokeWidth={2} />
                      <Area type="monotone" dataKey="completed" name="Tasks completed" stroke="#22c55e" fill="url(#gDone)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>

            <SectionCard className="lg:col-span-3" title="Upcoming Deadlines" description="Open orders due in the next 14 days.">
              {isLoading ? (
                <Loading />
              ) : !data?.upcoming_deadlines.length ? (
                <Empty>No open orders due in the next two weeks</Empty>
              ) : (
                <div className="space-y-2">
                  {data.upcoming_deadlines.map((d) => {
                    const u = urgency(d.days_left)
                    const c = URGENCY_CLASSES[u.color]
                    return (
                      <Link
                        key={d.po_id}
                        to={`/purchase/${d.po_id}`}
                        className="flex items-center p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        <div className={cn("mr-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full", c.bg)}>
                          <CalendarDays className={cn("h-5 w-5", c.text)} />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-medium leading-none text-gray-800 dark:text-white">
                            {d.po_id} – {d.company_name}
                          </p>
                          <p className="text-sm text-gray-500 dark:text-gray-400">
                            {d.days_left < 0 ? `${-d.days_left} day${d.days_left === -1 ? "" : "s"} overdue` : d.days_left === 0 ? "Due today" : `Due in ${d.days_left} day${d.days_left === 1 ? "" : "s"}`}
                          </p>
                        </div>
                        <div className={cn("ml-auto pl-2 font-medium", c.text)}>{u.label}</div>
                      </Link>
                    )
                  })}
                </div>
              )}
            </SectionCard>
          </div>

          <div className="grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            <SectionCard title="Recent Purchase Orders" description="Latest customer orders received.">
              {isLoading ? (
                <Loading />
              ) : !data?.recent_orders.length ? (
                <Empty>No orders yet</Empty>
              ) : (
                <div className="space-y-2">
                  {data.recent_orders.map((o) => (
                    <div key={o.po_id} className="flex items-center justify-between gap-2 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 dark:text-white">{o.po_id}</p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">{o.company_name}</p>
                      </div>
                      <div className="text-sm font-medium text-gray-800 dark:text-white">{fmtMoney(o.price)}</div>
                      <Button variant="ghost" size="sm" asChild className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/20">
                        <Link to={`/purchase/${o.po_id}`}>View</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard title="Quality Alerts" description="Unresolved issues, most severe first.">
              {isLoading ? (
                <Loading />
              ) : !data?.quality_alerts.length ? (
                <Empty>No open quality issues</Empty>
              ) : (
                <div className="space-y-2">
                  {data.quality_alerts.map((q) => (
                    <div key={q.issue_id} className="flex items-center justify-between gap-2 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-800 dark:text-white" title={q.title}>
                          {q.title}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          {q.issue_id}
                          {q.drawing_name && ` · ${q.drawing_name}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Pill tone={severityTone(q.severity)}>{q.severity}</Pill>
                        <Pill tone={issueStatusTone(q.status)}>{q.status}</Pill>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard title="Inventory Alerts" description="Items at or below their reorder level.">
              {isLoading ? (
                <Loading />
              ) : !data?.inventory_alerts.length ? (
                <Empty>All items are above reorder level</Empty>
              ) : (
                <div className="space-y-2">
                  {data.inventory_alerts.map((i) => (
                    <div key={i.material_id} className="flex items-center justify-between gap-2 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 dark:text-white">{i.material_id}</p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">{i.material_name}</p>
                      </div>
                      <div className={cn("whitespace-nowrap text-sm font-medium", i.material_qty <= 0 ? "text-red-600 dark:text-red-400" : "text-gray-800 dark:text-white")}>
                        {fmtNumber(i.material_qty)} {i.unit} left
                      </div>
                      <Button variant="ghost" size="sm" asChild className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/20">
                        <Link to="/inventory?tab=alerts">Reorder</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard title="Workload by Work Center" description="Open vs completed tasks per operation type.">
              {production.isLoading ? (
                <Loading />
              ) : !production.data?.tasks_by_type.length ? (
                <Empty>No tasks yet</Empty>
              ) : (
                <div className="h-[340px]">
                  <ResponsiveContainer>
                    <BarChart data={production.data.tasks_by_type} layout="vertical" margin={{ left: 40, right: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                      <YAxis type="category" dataKey="task_type_name" width={120} tick={{ fontSize: 12 }} />
                      <Tooltip {...tooltipStyle} />
                      <Legend />
                      <Bar dataKey="open" name="Open" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="done" name="Completed" stackId="a" fill="#22c55e" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
            <SectionCard title="Order Value" description="Completed vs still-open order value.">
              {isLoading || !data ? (
                <Loading />
              ) : (
                <div className="h-[340px]">
                  <ResponsiveContainer>
                    <BarChart
                      data={[
                        { name: "Completed", value: data.completed_order_value },
                        { name: "Open", value: data.total_order_value - data.completed_order_value },
                        { name: "This month", value: data.order_value_this_month },
                      ]}
                      margin={{ left: 10, right: 12, top: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tickFormatter={(v) => fmtCompact(Number(v))} tick={{ fontSize: 12 }} />
                      <Tooltip {...tooltipStyle} formatter={(v) => fmtMoney(Number(v))} />
                      <Bar dataKey="value" name="Value" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>
    </Page>
  )
}
