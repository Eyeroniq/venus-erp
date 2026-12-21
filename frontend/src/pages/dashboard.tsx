import { Link } from "react-router-dom"
import { format, parseISO } from "date-fns"
import { ArrowRight, ClipboardCheck, Download, Plus } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Empty, ErrorState, Loading, Metric, Metrics, Page, PageHeader, Pill, Progress, Section, severityTone, type Tone } from "@/components/common"
import { DataTable } from "@/components/data-table"
import { api } from "@/lib/api"
import { tooltipProps, useChartColors } from "@/lib/chart"
import { daysUntil, dueLabel, fmtDate, fmtMoney, fmtNumber } from "@/lib/format"
import { useAuth } from "@/lib/auth"
import { useJobCards, useOverview, useProductionStats, usePurchaseOrders, useQualityStats } from "@/lib/queries"
import { jobCardTone } from "@/pages/job-cards/job-cards-page"
import type { PurchaseOrder } from "@/lib/types"
import { cn } from "@/lib/utils"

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

interface Attention {
  key: string
  tone: Tone
  label: string
  title: string
  detail: string
  to: string
}

export default function DashboardPage() {
  const overview = useOverview()
  const open = usePurchaseOrders(false)
  const production = useProductionStats()
  const quality = useQualityStats()
  const colors = useChartColors()
  const { can } = useAuth()
  const o = overview.data
  const openValue = o ? o.total_order_value - o.completed_order_value : 0
  const pipeline = open.data ? [...open.data].sort((a, b) => a.deadline_date.localeCompare(b.deadline_date)) : undefined

  const attention: Attention[] = o
    ? [
        ...o.upcoming_deadlines
          .filter((d) => d.days_left <= 3)
          .map((d) => ({
            key: d.po_id,
            tone: (d.days_left < 0 ? "danger" : "warning") as Tone,
            label: d.days_left < 0 ? "Overdue" : "Due soon",
            title: `${d.po_id} for ${d.company_name}`,
            detail: dueLabel(d.deadline_date),
            to: `/purchase/${d.po_id}`,
          })),
        ...o.quality_alerts
          .filter((q) => q.severity === "Critical" || q.severity === "High")
          .map((q) => ({
            key: q.issue_id,
            tone: severityTone(q.severity),
            label: q.severity,
            title: q.title,
            detail: `${q.issue_id}${q.drawing_name ? `, ${q.drawing_name}` : ""} · ${q.status}`,
            to: "/quality",
          })),
        ...o.inventory_alerts.map((i) => ({
          key: i.material_id,
          tone: (i.material_qty <= 0 ? "danger" : "warning") as Tone,
          label: i.material_qty <= 0 ? "Out of stock" : "Low stock",
          title: i.material_name,
          detail: `${fmtNumber(i.material_qty)} ${i.unit} left, reorder at ${fmtNumber(i.reorder_level)}`,
          to: `/inventory?tab=alerts`,
        })),
      ]
    : []

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        description={`${format(new Date(), "EEEE, d MMMM yyyy")}. Live figures from orders, the shop floor and stores.`}
        actions={
          <>
            <Button variant="outline" onClick={downloadOrdersCsv}>
              <Download /> Export orders
            </Button>
            {can("jobcards.manage") && (
              <Button variant="outline" asChild>
                <Link to="/job-cards/new">
                  <ClipboardCheck /> New job card
                </Link>
              </Button>
            )}
            {can("orders.write") && (
              <Button asChild>
                <Link to="/purchase/create">
                  <Plus /> New purchase order
                </Link>
              </Button>
            )}
          </>
        }
      />

      {overview.error && <ErrorState error={overview.error} onRetry={() => overview.refetch()} />}

      <Metrics className="lg:grid-cols-5">
        <Metric
          label="Open order value"
          loading={overview.isLoading}
          value={fmtMoney(openValue)}
          context={o && `${o.active_orders} open orders · ${fmtMoney(o.completed_order_value)} delivered`}
          to="/purchase?tab=open"
        />
        <Metric
          label="Overdue orders"
          loading={overview.isLoading}
          value={o?.overdue_orders}
          context={o && (o.overdue_orders ? "Past their deadline" : "None past deadline")}
          tone={o?.overdue_orders ? "danger" : undefined}
          to="/purchase?tab=open"
        />
        <Metric
          label="Tasks in production"
          loading={production.isLoading}
          value={production.data?.open_tasks}
          context={production.data && (production.data.overdue_tasks ? `${production.data.overdue_tasks} overdue` : "All on schedule")}
          tone={production.data?.overdue_tasks ? "danger" : undefined}
          to="/production?tab=tasks"
        />
        <Metric
          label="Awaiting inspection"
          loading={quality.isLoading}
          value={quality.data?.awaiting_inspection}
          context={quality.data && (quality.data.pass_rate != null ? `${quality.data.pass_rate}% pass rate` : "No inspections yet")}
          to="/quality?tab=inspections"
        />
        <Metric
          label="Items to reorder"
          loading={overview.isLoading}
          value={o?.low_stock_count}
          context={o && `of ${o.inventory_items} tracked items`}
          tone={o?.low_stock_count ? "warning" : undefined}
          to="/inventory?tab=alerts"
        />
      </Metrics>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Section
          title="Order pipeline"
          description="Open orders, earliest deadline first."
          actions={
            <Button variant="ghost" size="sm" asChild>
              <Link to="/purchase">
                All orders <ArrowRight />
              </Link>
            </Button>
          }
        >
          <DataTable
            rows={pipeline}
            isLoading={open.isLoading}
            error={open.error}
            onRetry={() => open.refetch()}
            rowKey={(p) => p.po_id}
            pageSize={8}
            empty={{
              title: "No open orders",
              description: "New customer orders appear here with their deadline and progress.",
              action: can("orders.write") && (
                <Button size="sm" asChild>
                  <Link to="/purchase/create">New purchase order</Link>
                </Button>
              ),
            }}
            columns={[
              {
                header: "Order",
                cell: (p) => (
                  <Link to={`/purchase/${p.po_id}`} className="group block min-w-0">
                    <span className="whitespace-nowrap font-medium tnum group-hover:underline">{p.po_id}</span>
                    <span className="block truncate text-sm text-ink-3">{p.company_name}</span>
                  </Link>
                ),
              },
              {
                header: "Deadline",
                cell: (p) => {
                  const late = daysUntil(p.deadline_date) < 0
                  return (
                    <div className="whitespace-nowrap">
                      <div>{fmtDate(p.deadline_date)}</div>
                      <div className={cn("text-sm", late ? "font-medium text-danger" : "text-ink-3")}>{dueLabel(p.deadline_date)}</div>
                    </div>
                  )
                },
              },
              { header: "Tasks", cell: (p) => <Progress done={p.task_done} total={p.task_total} percent={p.progress} /> },
              {
                header: "Dispatched",
                cell: (p) => (
                  <span className="text-ink-2 tnum">
                    {p.dispatched_count} of {p.drawing_count}
                  </span>
                ),
              },
              { header: "Value", numeric: true, cell: (p) => <span className="font-medium tnum">{fmtMoney(p.price)}</span> },
            ]}
          />
        </Section>

        <Section title="Needs attention" description="Deadlines within 3 days, serious quality issues and low stock.">
          {overview.isLoading ? (
            <Loading rows={4} />
          ) : attention.length === 0 ? (
            <Empty compact title="Nothing needs attention" description="No order is due within 3 days, no serious issue is open and stock is above reorder levels." />
          ) : (
            <ul className="divide-y divide-rule border-y border-rule">
              {attention.map((a) => (
                <li key={a.key}>
                  <Link to={a.to} className="flex items-start gap-3 py-3 transition-colors duration-micro hover:bg-paper-2 sm:px-1">
                    <Pill tone={a.tone} className="mt-px w-[6.75rem] justify-start">
                      {a.label}
                    </Pill>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-medium">{a.title}</span>
                      <span className="block truncate text-sm text-ink-3">{a.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <RecentJobCards />

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="Throughput" description="Tasks completed per day over the last 14 days, against tasks created.">
          {overview.isLoading ? (
            <Loading rows={5} />
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer>
                <LineChart data={o?.production_trend ?? []} margin={{ left: -24, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={colors.rule} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d) => format(parseISO(d), "d MMM")}
                    tick={{ fontSize: 12, fill: colors.muted }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: colors.muted }} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipProps} cursor={{ stroke: colors.rule }} labelFormatter={(d) => fmtDate(String(d))} />
                  <Line type="monotone" dataKey="created" name="Created" stroke={colors.muted} strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
                  <Line type="monotone" dataKey="completed" name="Completed" stroke={colors.signal} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
              <div className="mt-2 flex gap-5 text-sm text-ink-3">
                <span className="flex items-center gap-2">
                  <span className="h-0.5 w-4 rounded bg-signal" /> Completed
                </span>
                <span className="flex items-center gap-2">
                  <span className="w-4 border-t-[1.5px] border-dashed border-ink-3" /> Created
                </span>
              </div>
            </div>
          )}
        </Section>

        <Section title="Workload by operation" description="Open and completed tasks per work center.">
          {production.isLoading ? (
            <Loading rows={5} />
          ) : !production.data?.tasks_by_type.length ? (
            <Empty compact title="No tasks yet" description="Assign tasks to drawings to see where the work sits." />
          ) : (
            <div>
              <div style={{ height: Math.max(200, production.data.tasks_by_type.length * 26 + 40) }}>
              <ResponsiveContainer>
                <BarChart data={production.data.tasks_by_type} layout="vertical" margin={{ left: 0, right: 8, top: 0, bottom: 0 }} barCategoryGap={6}>
                  <CartesianGrid horizontal={false} stroke={colors.rule} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: colors.muted }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="task_type_name" width={128} tick={{ fontSize: 12, fill: colors.ink }} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipProps} cursor={{ fill: colors.paper3, opacity: 0.5 }} />
                  <Bar dataKey="open" name="Open" stackId="a" fill={colors.ink} />
                  <Bar dataKey="done" name="Completed" stackId="a" fill={colors.rule} radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
              </div>
              <div className="mt-2 flex gap-5 text-sm text-ink-3">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-ink-2" /> Open
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rule" /> Completed
                </span>
              </div>
            </div>
          )}
        </Section>
      </div>
    </Page>
  )
}

function RecentJobCards() {
  const { can } = useAuth()
  const q = useJobCards()
  return (
    <Section
      title="Job cards"
      description="Latest cards, named by drawing number. Open one to see its drawing and every process."
      actions={
        <>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/job-cards">
              All job cards <ArrowRight />
            </Link>
          </Button>
          {can("jobcards.manage") && (
            <Button size="sm" variant="outline" asChild>
              <Link to="/job-cards/new">
                <Plus /> New job card
              </Link>
            </Button>
          )}
        </>
      }
    >
      <DataTable
        rows={q.data?.slice(0, 6)}
        isLoading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        rowKey={(j) => j.job_card_id}
        pageSize={6}
        empty={{
          title: "No job cards yet",
          description: can("jobcards.manage") ? "Create a card for each part batch: drawing, processes, operators and inspection." : "Job cards appear here once an admin creates them.",
          action: can("jobcards.manage") && (
            <Button size="sm" asChild>
              <Link to="/job-cards/new">New job card</Link>
            </Button>
          ),
        }}
        columns={[
          {
            header: "Drawing number",
            cell: (j) => (
              <Link to={`/job-cards/${j.job_card_id}`} className="group block">
                <span className="whitespace-nowrap font-medium tnum group-hover:underline">{j.drawing_number}</span>
                <span className="block text-sm text-ink-3">{j.part_name ?? j.job_card_id}</span>
              </Link>
            ),
          },
          { header: "Customer", cell: (j) => j.customer_name ?? <span className="text-ink-3">Not set</span> },
          { header: "Qty", numeric: true, cell: (j) => <span className="tnum">{fmtNumber(j.quantity)}</span> },
          { header: "Processes", cell: (j) => <Progress done={j.operations_done} total={j.operation_count} /> },
          { header: "Status", cell: (j) => <Pill tone={jobCardTone(j.status)}>{j.status}</Pill> },
        ]}
      />
    </Section>
  )
}
