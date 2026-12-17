import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { AlertTriangle, ArrowDownUp, Boxes, FileEdit, IndianRupee, MoreHorizontal, Package, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Field, Page, PageHeader, Pill, SectionCard, StatCard, StatGrid, stockTone } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { CATEGORY_LABELS, fmtCompact, fmtMoney, fmtNumber } from "@/lib/format"
import { useAdjustInventory, useDeleteInventory, useInventory, useUpdateInventory } from "@/lib/queries"
import type { InventoryItem } from "@/lib/types"
import { InventoryFields, formFromItem, toInput, type InventoryFormState } from "./inventory-form"

function EditDialog({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  const update = useUpdateInventory()
  const [form, setForm] = useState<InventoryFormState>(formFromItem(item))
  useEffect(() => setForm(formFromItem(item)), [item])
  return (
    <FormDialog
      open={!!item}
      onOpenChange={(o) => !o && onClose()}
      title={`Edit ${item?.material_id}`}
      description="Use “Adjust stock” to receive or issue quantity."
      submitLabel="Save changes"
      busy={update.isPending}
      wide
      onSubmit={() => {
        const body = toInput(form)
        if (typeof body === "string") return toast({ title: "Check the form", description: body, variant: "destructive" })
        const { material_qty: _qty, ...rest } = body
        if (item) update.mutate({ id: item.material_id, ...rest }, { onSuccess: onClose })
      }}
    >
      <InventoryFields form={form} setForm={setForm} hideQty />
    </FormDialog>
  )
}

function AdjustDialog({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  const adjust = useAdjustInventory()
  const [mode, setMode] = useState<"in" | "out">("in")
  const [qty, setQty] = useState("")
  useEffect(() => {
    setMode("in")
    setQty("")
  }, [item])
  const n = Number(qty) || 0
  const after = item ? item.material_qty + (mode === "in" ? n : -n) : 0
  return (
    <FormDialog
      open={!!item}
      onOpenChange={(o) => !o && onClose()}
      title={`Adjust stock · ${item?.material_name}`}
      description={item ? `Currently ${fmtNumber(item.material_qty)} ${item.unit} in stock.` : undefined}
      submitLabel={mode === "in" ? "Receive stock" : "Issue stock"}
      busy={adjust.isPending}
      onSubmit={() => item && n > 0 && adjust.mutate({ id: item.material_id, delta: mode === "in" ? n : -n }, { onSuccess: onClose })}
    >
      <div className="flex gap-2">
        <Button type="button" variant={mode === "in" ? "default" : "outline"} className="flex-1" onClick={() => setMode("in")}>
          Receive (+)
        </Button>
        <Button type="button" variant={mode === "out" ? "default" : "outline"} className="flex-1" onClick={() => setMode("out")}>
          Issue / scrap (−)
        </Button>
      </div>
      <Field label={`Quantity (${item?.unit ?? ""})`}>
        <Input type="number" min="0.01" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} required autoFocus />
      </Field>
      {n > 0 && item && (
        <p className={after < 0 ? "text-sm text-red-600" : "text-sm text-muted-foreground"}>
          {after < 0 ? "Not enough stock." : `New balance: ${fmtNumber(after)} ${item.unit}`}
        </p>
      )}
    </FormDialog>
  )
}

function InventoryTable({ category, lowStock }: { category?: string; lowStock?: boolean }) {
  const { data, isLoading, error } = useInventory({ category, low_stock: lowStock || undefined })
  const del = useDeleteInventory()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<InventoryItem | null>(null)
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null)

  const columns: Column<InventoryItem>[] = [
    { header: "ID", cell: (i) => <span className="font-medium whitespace-nowrap text-gray-800 dark:text-white">{i.material_id}</span> },
    { header: "Name", cell: (i) => <span className="text-gray-700 dark:text-gray-300">{i.material_name}</span> },
    {
      header: "Category",
      cell: (i) => (
        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 whitespace-nowrap">
          {CATEGORY_LABELS[i.category] ?? i.category}
        </span>
      ),
    },
    {
      header: "Quantity",
      cell: (i) => (
        <div>
          <span className="font-medium text-gray-800 dark:text-white">{fmtNumber(i.material_qty)}</span>{" "}
          <span className="text-gray-500 dark:text-gray-400 text-xs">{i.unit}</span>
          {i.reorder_level > 0 && <div className="text-xs text-gray-500">reorder at {fmtNumber(i.reorder_level)}</div>}
        </div>
      ),
    },
    {
      header: "Value",
      cell: (i) => (
        <div>
          <div>{fmtMoney(i.stock_value)}</div>
          <div className="text-xs text-gray-500">{i.unit_price != null ? `${fmtMoney(i.unit_price)}/${i.unit}` : "no cost set"}</div>
        </div>
      ),
    },
    { header: "Location", cell: (i) => <span className="text-gray-700 dark:text-gray-300">{i.location ?? "—"}</span> },
    { header: "Status", cell: (i) => <Pill tone={stockTone(i.stock_status)}>{i.stock_status}</Pill> },
    {
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (i) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open menu</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[170px]">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => setAdjusting(i)}>
              <ArrowDownUp className="mr-2 h-4 w-4 text-purple-500" /> Adjust stock
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setEditing(i)}>
              <FileEdit className="mr-2 h-4 w-4 text-amber-500" /> Edit item
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-600 dark:text-red-400"
              onClick={async () => {
                if (await confirm({ title: `Delete ${i.material_name}?`, confirmLabel: "Delete item", destructive: true })) del.mutate(i.material_id)
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete item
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
        rowKey={(i) => i.material_id}
        isLoading={isLoading}
        error={error}
        searchText={(i) => `${i.material_id} ${i.material_name} ${i.location ?? ""}`}
        searchPlaceholder="Search items…"
        empty={lowStock ? "Nothing needs reordering" : "No items in this category"}
      />
      <EditDialog item={editing} onClose={() => setEditing(null)} />
      <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)} />
    </>
  )
}

const TABS = [
  { id: "all", label: "All Items", title: "Inventory Items", description: "View and manage all inventory items in the system." },
  { id: "raw", label: "Raw Materials", title: "Raw Materials", description: "Bar stock, plates and sheets waiting to be machined." },
  { id: "wip", label: "Work In Progress", title: "Work In Progress", description: "Semi-finished parts on the shop floor." },
  { id: "finished", label: "Finished Goods", title: "Finished Goods", description: "Completed parts ready for dispatch." },
  { id: "tool", label: "Tools", title: "Tools & Equipment", description: "Inserts, drills, taps and other consumable tooling." },
  { id: "packaging", label: "Packaging", title: "Packaging Material", description: "Crates, wraps and other packing material." },
  { id: "alerts", label: "Stock Alerts", title: "Stock Alerts", description: "Items at or below their reorder level." },
]

export default function InventoryPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "all"
  const { data: all, isLoading } = useInventory()
  const low = all?.filter((i) => i.stock_status !== "In Stock").length ?? 0
  const out = all?.filter((i) => i.stock_status === "Out of Stock").length ?? 0
  const value = all?.reduce((s, i) => s + i.stock_value, 0) ?? 0
  const raw = all?.filter((i) => i.category === "raw").length ?? 0

  return (
    <Page>
      <PageHeader
        title="Inventory Management"
        actions={
          <Button className="btn-primary-gradient" asChild>
            <Link to="/inventory/add">
              <Plus className="mr-2 h-4 w-4" /> Add Inventory Item
            </Link>
          </Button>
        }
      />
      <StatGrid>
        <StatCard color="purple" icon={Package} title="Items Tracked" loading={isLoading} value={all?.length} hint={`${raw} raw materials`} />
        <StatCard color="blue" icon={IndianRupee} title="Stock Value" loading={isLoading} value={fmtMoney(value)} hint={`≈ ${fmtCompact(value)} at unit cost`} />
        <StatCard color="amber" icon={AlertTriangle} title="Need Reordering" loading={isLoading} value={low} hint="At or below reorder level" />
        <StatCard color="red" icon={Boxes} title="Out of Stock" loading={isLoading} value={out} hint={out ? "Production may be blocked" : "Everything available"} />
      </StatGrid>
      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })} className="space-y-6">
        <TabsList className="tabs-enhanced flex-wrap h-auto">
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
              {t.id === "alerts" && low > 0 && <span className="ml-1.5 rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">{low}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            <SectionCard title={t.title} description={t.description}>
              <InventoryTable category={["all", "alerts"].includes(t.id) ? undefined : t.id} lowStock={t.id === "alerts"} />
            </SectionCard>
          </TabsContent>
        ))}
      </Tabs>
    </Page>
  )
}
