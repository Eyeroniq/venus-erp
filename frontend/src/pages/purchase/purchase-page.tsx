import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { CheckCircle, Eye, FileEdit, MoreHorizontal, Plus, RotateCcw, ShoppingCart, Trash2 } from "lucide-react"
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
import { Page, PageHeader, Pill, ProgressBar, SectionCard } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { CompanyDialog } from "@/components/erp-forms"
import { daysUntil, dueLabel, fmtDate, fmtMoney } from "@/lib/format"
import { useCompanies, useDeleteCompany, useDeletePurchaseOrder, usePurchaseOrders, useUpdatePurchaseOrder } from "@/lib/queries"
import type { Company, PurchaseOrder } from "@/lib/types"
import { cn } from "@/lib/utils"

function OrdersTable({ status }: { status?: boolean }) {
  const { data, isLoading, error } = usePurchaseOrders(status)
  const update = useUpdatePurchaseOrder()
  const del = useDeletePurchaseOrder()
  const confirm = useConfirm()
  const navigate = useNavigate()

  const columns: Column<PurchaseOrder>[] = [
    {
      header: "PO Number",
      cell: (o) => (
        <Link to={`/purchase/${o.po_id}`} className="font-medium whitespace-nowrap text-blue-600 hover:underline dark:text-blue-400">
          {o.po_id}
        </Link>
      ),
    },
    {
      header: "Company",
      cell: (o) => (
        <div>
          <div className="font-medium text-gray-800 dark:text-white">{o.company_name}</div>
          <div className="text-xs text-gray-500">Received {fmtDate(o.created_at)}</div>
        </div>
      ),
    },
    {
      header: "Deadline",
      cell: (o) => (
        <div>
          <div>{fmtDate(o.deadline_date)}</div>
          {!o.status && (
            <div className={cn("text-xs", daysUntil(o.deadline_date) < 0 ? "text-red-600 dark:text-red-400 font-medium" : "text-gray-500")}>
              {dueLabel(o.deadline_date)}
            </div>
          )}
        </div>
      ),
    },
    { header: "Value", cell: (o) => <span className="font-medium">{fmtMoney(o.price)}</span>, className: "text-right" },
    {
      header: "Progress",
      cell: (o) => (
        <div className="flex items-center gap-2">
          <ProgressBar value={o.progress} color={o.progress === 100 ? "green" : "blue"} />
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {o.task_done}/{o.task_total} tasks
          </span>
        </div>
      ),
    },
    { header: "Drawings", cell: (o) => <span className="text-sm">{o.dispatched_count}/{o.drawing_count} dispatched</span> },
    {
      header: "Status",
      cell: (o) =>
        o.status ? (
          <Pill tone="green" icon="check">Completed</Pill>
        ) : daysUntil(o.deadline_date) < 0 ? (
          <Pill tone="red" icon="alert">Overdue</Pill>
        ) : (
          <Pill tone="blue">Open</Pill>
        ),
    },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (o) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open menu</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[180px]">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => navigate(`/purchase/${o.po_id}`)}>
              <Eye className="mr-2 h-4 w-4 text-blue-500" /> View details
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => update.mutate({ id: o.po_id, status: !o.status })}>
              {o.status ? <RotateCcw className="mr-2 h-4 w-4 text-amber-500" /> : <CheckCircle className="mr-2 h-4 w-4 text-green-500" />}
              {o.status ? "Reopen order" : "Mark completed"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-600 dark:text-red-400"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Delete ${o.po_id}?`,
                    description: `This also deletes its ${o.drawing_count} drawing(s) and ${o.task_total} task(s). This cannot be undone.`,
                    confirmLabel: "Delete order",
                    destructive: true,
                  })
                )
                  del.mutate(o.po_id)
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete order
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <DataTable
      rows={data}
      columns={columns}
      rowKey={(o) => o.po_id}
      isLoading={isLoading}
      error={error}
      searchText={(o) => `${o.po_id} ${o.company_name} ${o.notes ?? ""}`}
      searchPlaceholder="Search orders…"
      empty="No purchase orders"
    />
  )
}

function CompaniesTable() {
  const { data, isLoading, error } = useCompanies()
  const del = useDeleteCompany()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [editing, setEditing] = useState<Company | null>(null)
  const [open, setOpen] = useState(false)

  const columns: Column<Company>[] = [
    { header: "ID", cell: (c) => <span className="font-medium whitespace-nowrap text-gray-800 dark:text-white">{c.company_id}</span> },
    { header: "Name", cell: (c) => c.company_name },
    { header: "Contact Person", cell: (c) => c.contact_person ?? "—" },
    {
      header: "Contact",
      cell: (c) => (
        <div className="text-sm">
          <div>{c.email ?? "—"}</div>
          <div className="text-xs text-gray-500">{c.phone}</div>
        </div>
      ),
    },
    { header: "Orders", cell: (c) => `${c.open_order_count} open / ${c.order_count}` },
    { header: "Status", cell: (c) => <Pill tone={c.is_active ? "green" : "gray"}>{c.is_active ? "Active" : "Inactive"}</Pill> },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (c) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open menu</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[180px]">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem
              onClick={() => {
                setEditing(c)
                setOpen(true)
              }}
            >
              <FileEdit className="mr-2 h-4 w-4 text-amber-500" /> Edit company
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate(`/purchase/create?company=${c.company_id}`)}>
              <ShoppingCart className="mr-2 h-4 w-4 text-blue-500" /> Create order
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-600 dark:text-red-400"
              onClick={async () => {
                if (await confirm({ title: `Delete ${c.company_name}?`, confirmLabel: "Delete company", destructive: true })) del.mutate(c.company_id)
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete company
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <>
      <DataTable
        rows={data}
        columns={columns}
        rowKey={(c) => c.company_id}
        isLoading={isLoading}
        error={error}
        searchText={(c) => `${c.company_id} ${c.company_name} ${c.contact_person ?? ""} ${c.email ?? ""}`}
        searchPlaceholder="Search companies…"
        toolbar={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Add company
          </Button>
        }
      />
      <CompanyDialog open={open} onOpenChange={setOpen} company={editing} />
    </>
  )
}

export default function PurchasePage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "orders"
  return (
    <Page>
      <PageHeader
        title="Purchase Management"
        description="Customer purchase orders, the drawings on them, and the companies that place them."
        actions={
          <Button className="btn-primary-gradient" asChild>
            <Link to="/purchase/create">
              <Plus className="mr-2 h-4 w-4" /> New Purchase Order
            </Link>
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })} className="space-y-6">
        <TabsList className="tabs-enhanced">
          <TabsTrigger value="orders">All Orders</TabsTrigger>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="companies">Companies</TabsTrigger>
        </TabsList>
        <TabsContent value="orders">
          <SectionCard title="Purchase Orders" description="View and manage all purchase orders in the system.">
            <OrdersTable />
          </SectionCard>
        </TabsContent>
        <TabsContent value="open">
          <SectionCard title="Open Orders" description="Orders still in production.">
            <OrdersTable status={false} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="completed">
          <SectionCard title="Completed Orders" description="Orders that have been fulfilled.">
            <OrdersTable status={true} />
          </SectionCard>
        </TabsContent>
        <TabsContent value="companies">
          <SectionCard title="Companies" description="Manage your customer database and relationships.">
            <CompaniesTable />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </Page>
  )
}
