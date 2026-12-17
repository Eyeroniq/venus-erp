import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowDownUp, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Field, Metric, Metrics, Nil, Page, PageHeader, Pill, stockTone } from "@/components/common"
import { DataTable, type Column } from "@/components/data-table"
import { useConfirm } from "@/components/confirm-dialog"
import { FormDialog } from "@/components/erp-forms"
import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth"
import { CATEGORY_LABELS, fmtMoney, fmtNumber } from "@/lib/format"
import { useAdjustInventory, useDeleteInventory, useInventory, useUpdateInventory } from "@/lib/queries"
import type { InventoryItem } from "@/lib/types"
import { cn } from "@/lib/utils"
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
      description="To receive or issue quantity, use Adjust stock instead."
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
      title={`Adjust stock of ${item?.material_name ?? ""}`}
      description={item ? `${fmtNumber(item.material_qty)} ${item.unit} in stock now.` : undefined}
      submitLabel={mode === "in" ? "Receive stock" : "Issue stock"}
      busy={adjust.isPending}
      onSubmit={() => item && n > 0 && after >= 0 && adjust.mutate({ id: item.material_id, delta: mode === "in" ? n : -n }, { onSuccess: onClose })}
    >
      <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 gap-1 rounded-md bg-paper-3 p-1">
        {(["in", "out"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "h-8 rounded-[5px] text-base font-medium transition-colors duration-micro",
              mode === m ? "bg-background text-foreground shadow-[0_1px_2px_oklch(20%_0.02_255/0.08)]" : "text-ink-3 hover:text-foreground",
            )}
          >
            {m === "in" ? "Receive" : "Issue or scrap"}
          </button>
        ))}
      </div>
      <Field label={`Quantity (${item?.unit ?? ""})`} htmlFor="adj-qty">
        <Input id="adj-qty" type="number" inputMode="decimal" min="0.01" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} required autoFocus aria-invalid={after < 0} />
      </Field>
      {n > 0 && item && (
        <p className={cn("text-base tnum", after < 0 ? "text-danger" : "text-ink-3")}>
          {after < 0 ? `Only ${fmtNumber(item.material_qty)} ${item.unit} in stock.` : `New balance ${fmtNumber(after)} ${item.unit}.`}
        </p>
      )}
    </FormDialog>
  )
}

function InventoryTable({ category, lowStock }: { category?: string; lowStock?: boolean }) {
  const q = useInventory({ category, low_stock: lowStock || undefined })
  const del = useDeleteInventory()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<InventoryItem | null>(null)
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null)
  const { can } = useAuth()

  const columns: Column<InventoryItem>[] = [
    {
      header: "Item",
      cell: (i) => (
        <div className="min-w-[180px]">
          <div className="font-medium">{i.material_name}</div>
          <div className="text-sm text-ink-3 tnum">{i.material_id}</div>
        </div>
      ),
    },
    { header: "Category", cell: (i) => <span className="whitespace-nowrap text-ink-2">{CATEGORY_LABELS[i.category] ?? i.category}</span> },
    { header: "Location", cell: (i) => i.location ?? <Nil>Not set</Nil> },
    { header: "Status", cell: (i) => <Pill tone={stockTone(i.stock_status)}>{i.stock_status}</Pill> },
    {
      header: "In stock",
      numeric: true,
      cell: (i) => (
        <div className="whitespace-nowrap">
          <span className="font-medium">{fmtNumber(i.material_qty)}</span> <span className="text-ink-3">{i.unit}</span>
          {i.reorder_level > 0 && <div className="text-sm text-ink-3">reorder at {fmtNumber(i.reorder_level)}</div>}
        </div>
      ),
    },
    {
      header: "Value",
      numeric: true,
      cell: (i) => (
        <div className="whitespace-nowrap">
          <div>{fmtMoney(i.stock_value)}</div>
          <div className="text-sm text-ink-3">{i.unit_price != null ? `${fmtMoney(i.unit_price)} per ${i.unit}` : "No unit cost"}</div>
        </div>
      ),
    },
    {
      header: <span className="sr-only">Actions</span>,
      className: "w-10",
      cell: (i) =>
        !can("inventory.write") && !can("inventory.delete") ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${i.material_name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {can("inventory.write") && (
              <>
                <DropdownMenuItem onClick={() => setAdjusting(i)}>
                  <ArrowDownUp /> Adjust stock
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEditing(i)}>
                  <Pencil /> Edit item
                </DropdownMenuItem>
              </>
            )}
            {can("inventory.delete") && <DropdownMenuSeparator />}
            {can("inventory.delete") && (
            <DropdownMenuItem
              className="text-danger focus:text-danger"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Delete ${i.material_name}?`,
                    description: "Items already issued to tasks cannot be deleted.",
                    confirmLabel: "Delete item",
                    destructive: true,
                  })
                )
                  del.mutate(i.material_id)
              }}
            >
              <Trash2 /> Delete item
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
        rowKey={(i) => i.material_id}
        isLoading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        searchText={(i) => `${i.material_id} ${i.material_name} ${i.location ?? ""}`}
        searchPlaceholder="Filter by name, ID or store"
        searchParam="q"
        empty={
          lowStock
            ? { title: "Nothing to reorder", description: "Every item is above its reorder level." }
            : {
                title: "No items in this category",
                description: "Items you add here can be issued to production tasks.",
                action: can("inventory.write") && (
                  <Button size="sm" asChild>
                    <Link to="/inventory/add">New inventory item</Link>
                  </Button>
                ),
              }
        }
      />
      <EditDialog item={editing} onClose={() => setEditing(null)} />
      <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)} />
    </>
  )
}

const TABS = [
  { id: "all", label: "All items" },
  { id: "raw", label: "Raw material" },
  { id: "wip", label: "Work in progress" },
  { id: "finished", label: "Finished goods" },
  { id: "tool", label: "Tools" },
  { id: "packaging", label: "Packaging" },
  { id: "alerts", label: "Reorder" },
]

export default function InventoryPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") ?? "all"
  const { data: all, isLoading } = useInventory()
  const low = all?.filter((i) => i.stock_status !== "In Stock").length ?? 0
  const out = all?.filter((i) => i.stock_status === "Out of Stock").length ?? 0
  const value = all?.reduce((s, i) => s + i.stock_value, 0) ?? 0
  const raw = all?.filter((i) => i.category === "raw") ?? []

  return (
    <Page>
      <PageHeader
        title="Inventory"
        description="Raw material, tooling, work in progress and finished parts across all stores."
        actions={
          can("inventory.write") && (
            <Button asChild>
              <Link to="/inventory/add">
                <Plus /> New item
              </Link>
            </Button>
          )
        }
      />
      <Metrics>
        <Metric label="Stock value" loading={isLoading} value={fmtMoney(value)} context="At unit cost" />
        <Metric label="Items tracked" loading={isLoading} value={all?.length} context={`${raw.length} raw materials`} />
        <Metric
          label="To reorder"
          loading={isLoading}
          value={low}
          context={low ? "At or below reorder level" : "All above reorder level"}
          tone={low ? "warning" : undefined}
          to="/inventory?tab=alerts"
        />
        <Metric
          label="Out of stock"
          loading={isLoading}
          value={out}
          context={out ? "Tasks needing these are blocked" : "Everything available"}
          tone={out ? "danger" : undefined}
          to="/inventory?tab=alerts"
        />
      </Metrics>
      <Tabs value={tab} onValueChange={(t) => setParams({ tab: t }, { replace: true })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
              {t.id === "alerts" && low > 0 && <span className="rounded-full bg-warning-soft px-1.5 text-sm text-warning tnum">{low}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            <InventoryTable category={["all", "alerts"].includes(t.id) ? undefined : t.id} lowStock={t.id === "alerts"} />
          </TabsContent>
        ))}
      </Tabs>
    </Page>
  )
}
