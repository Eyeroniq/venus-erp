import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { CheckCircle2, Eye, MoreHorizontal, Pencil, Plus, RotateCcw, ShoppingCart, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Nil, Page, PageHeader, Pill, Progress } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { CompanyDialog } from "@/components/erp-forms"
import { useAuth } from "@/lib/auth"
import { daysUntil, dueLabel, fmtDate, fmtMoney, fmtNumber } from "@/lib/format"
import { useCompanies, useDeleteCompany, useDeletePurchaseOrder, usePurchaseOrders, useUpdatePurchaseOrder } from "@/lib/queries"
import type { Company, PurchaseOrder } from "@/lib/types"
import { cn } from "@/lib/utils"

export function OrderStatus({ o }: { o: Pick<PurchaseOrder, "status" | "deadline_date"> }) {
  if (o.status) return <Pill tone="success">Completed</Pill>
  if (daysUntil(o.deadline_date) < 0) return <Pill tone="danger">Overdue</Pill>
  return <Pill tone="info">Open</Pill>
}

function OrdersTable({ status }: { status?: boolean }) {
  const q = usePurchaseOrders(status)
  const update = useUpdatePurchaseOrder()
  const del = useDeletePurchaseOrder()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const { can } = useAuth()

  const columns: Column<PurchaseOrder>[] = [
    {
      header: "Order",
      cell: (o) => (
        <div>
          <Link to={`/purchase/${o.po_id}`} className="whitespace-nowrap font-medium tnum hover:underline">
            {o.po_id}
          </Link>
          {o.customer_po_number && <div className="whitespace-nowrap text-sm text-ink-3 tnum">PO {o.customer_po_number}</div>}
        </div>
      ),
    },
    {
      header: "Customer",
      cell: (o) => (
        <div className="min-w-0">
          <div className="truncate">{o.company_name}</div>
          <div className="text-sm text-ink-3">Received {fmtDate(o.created_at)}</div>
        </div>
      ),
    },
    {
      header: "Deadline",
      cell: (o) => (
        <div className="whitespace-nowrap">
          <div>{fmtDate(o.deadline_date)}</div>
          {!o.status && (
            <div className={cn("text-sm", daysUntil(o.deadline_date) < 0 ? "font-medium text-danger" : "text-ink-3")}>{dueLabel(o.deadline_date)}</div>
          )}
        </div>
      ),
    },
    {
      header: "Qty",
      numeric: true,
      cell: (o) => (
        <span className="tnum">
          {fmtNumber(o.total_quantity)} <span className="text-ink-3">in {o.drawing_count}</span>
        </span>
      ),
    },
    { header: "Tasks", cell: (o) => <Progress done={o.task_done} total={o.task_total} percent={o.progress} /> },
    {
      header: "Dispatched",
      cell: (o) => (
        <span className="text-ink-2 tnum">
          {o.dispatched_count} of {o.drawing_count}
        </span>
      ),
    },
    { header: "Status", cell: (o) => <OrderStatus o={o} /> },
    { header: "Value", numeric: true, cell: (o) => <span className="font-medium tnum">{fmtMoney(o.price)}</span> },
    {
      header: <span className="sr-only">Actions</span>,
      className: "w-10",
      cell: (o) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${o.po_id}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => navigate(`/purchase/${o.po_id}`)}>
              <Eye /> Open order
            </DropdownMenuItem>
            {can("orders.write") && (
              <DropdownMenuItem onClick={() => update.mutate({ id: o.po_id, status: !o.status })}>
                {o.status ? <RotateCcw /> : <CheckCircle2 />}
                {o.status ? "Reopen order" : "Mark completed"}
              </DropdownMenuItem>
            )}
            {can("orders.delete") && <DropdownMenuSeparator />}
            {can("orders.delete") && (
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Delete ${o.po_id}?`,
                    description: `This also deletes its ${o.drawing_count} drawings and ${o.task_total} tasks. It cannot be undone.`,
                    confirmLabel: "Delete order",
                    destructive: true,
                  })
                )
                  del.mutate(o.po_id)
              }}
            >
              <Trash2 /> Delete order
            </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <DataTable
      rows={q.data}
      columns={columns}
      rowKey={(o) => o.po_id}
      isLoading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      searchText={(o) => `${o.po_id} ${o.customer_po_number ?? ""} ${o.company_name} ${o.notes ?? ""}`}
      searchPlaceholder="Filter by order, customer PO or customer"
      searchParam="q"
      empty={
        status === true
          ? { title: "No completed orders yet", description: "Orders move here when you mark them completed." }
          : {
              title: status === false ? "No open orders" : "No purchase orders yet",
              description: "A purchase order holds the customer, deadline, value and the drawings to manufacture.",
              action: can("orders.write") && (
                <Button size="sm" asChild>
                  <Link to="/purchase/create">New purchase order</Link>
                </Button>
              ),
            }
      }
    />
  )
}

function CompaniesTable() {
  const q = useCompanies()
  const del = useDeleteCompany()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [editing, setEditing] = useState<Company | null>(null)
  const [open, setOpen] = useState(false)
  const { can } = useAuth()
  const anyAction = can("companies.write") || can("orders.write") || can("companies.delete")

  const columns: Column<Company>[] = [
    { header: "ID", cell: (c) => <span className="whitespace-nowrap font-medium tnum">{c.company_id}</span> },
    { header: "Company", cell: (c) => c.company_name },
    { header: "Contact", cell: (c) => c.contact_person ?? <Nil /> },
    {
      header: "Email and phone",
      cell: (c) => (
        <div>
          <div>{c.email ?? <Nil>No email</Nil>}</div>
          {c.phone && <div className="text-sm text-ink-3 tnum">{c.phone}</div>}
        </div>
      ),
    },
    {
      header: "Orders",
      cell: (c) => (
        <span className="tnum">
          {c.open_order_count} open <span className="text-ink-3">of {c.order_count}</span>
        </span>
      ),
    },
    { header: "Status", cell: (c) => <Pill tone={c.is_active ? "success" : "neutral"}>{c.is_active ? "Active" : "Inactive"}</Pill> },
    {
      header: <span className="sr-only">Actions</span>,
      className: "w-10",
      cell: (c) =>
        !anyAction ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.company_name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {can("companies.write") && (
              <DropdownMenuItem
                onClick={() => {
                  setEditing(c)
                  setOpen(true)
                }}
              >
                <Pencil /> Edit company
              </DropdownMenuItem>
            )}
            {can("orders.write") && (
              <DropdownMenuItem onClick={() => navigate(`/purchase/create?company=${c.company_id}`)}>
                <ShoppingCart /> New order for company
              </DropdownMenuItem>
            )}
            {can("companies.delete") && <DropdownMenuSeparator />}
            {can("companies.delete") && (
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Delete ${c.company_name}?`,
                    description: "Companies with orders cannot be deleted; mark them inactive instead.",
                    confirmLabel: "Delete company",
                    destructive: true,
                  })
                )
                  del.mutate(c.company_id)
              }}
            >
              <Trash2 /> Delete company
            </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        ),
    },
  ]

  return (
    <>
      <DataTable
        rows={q.data}
        columns={columns}
        rowKey={(c) => c.company_id}
        isLoading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        searchText={(c) => `${c.company_id} ${c.company_name} ${c.contact_person ?? ""} ${c.email ?? ""}`}
        searchPlaceholder="Filter companies"
        searchParam="q"
        rowClassName={(c) => (c.is_active ? undefined : "text-ink-3")}
        empty={{ title: "No companies yet", description: "Add the customers who send you purchase orders." }}
        toolbar={
          can("companies.write") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditing(null)
                setOpen(true)
              }}
            >
              <Plus /> Add company
            </Button>
          )
        }
      />
      <CompanyDialog open={open} onOpenChange={setOpen} company={editing} />
    </>
  )
}

export default function PurchasePage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "orders"
  return (
    <Page>
      <PageHeader
        title="Purchase orders"
        description="Customer orders, the drawings on each one, and the companies that place them."
        actions={
          can("orders.write") && (
            <Button asChild>
              <Link to="/purchase/create">
                <Plus /> New purchase order
              </Link>
            </Button>
          )
        }
      />
      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="orders">All orders</TabsTrigger>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="companies">Companies</TabsTrigger>
        </TabsList>
        <TabsContent value="orders">
          <OrdersTable />
        </TabsContent>
        <TabsContent value="open">
          <OrdersTable status={false} />
        </TabsContent>
        <TabsContent value="completed">
          <OrdersTable status={true} />
        </TabsContent>
        <TabsContent value="companies">
          <CompaniesTable />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
