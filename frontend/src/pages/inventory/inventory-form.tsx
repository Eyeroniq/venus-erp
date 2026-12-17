import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field } from "@/components/common"
import { CATEGORY_LABELS } from "@/lib/format"
import type { InventoryInput } from "@/lib/queries"
import type { InventoryCategory, InventoryItem } from "@/lib/types"

export const UNITS = [
  { id: "pcs", name: "Pieces" },
  { id: "kg", name: "Kilograms" },
  { id: "g", name: "Grams" },
  { id: "l", name: "Liters" },
  { id: "m", name: "Meters" },
  { id: "m2", name: "Square Meters" },
  { id: "box", name: "Boxes" },
  { id: "roll", name: "Rolls" },
  { id: "sheet", name: "Sheets" },
  { id: "unit", name: "Units" },
  { id: "set", name: "Sets" },
]

export const LOCATIONS = [
  "Raw Material Store",
  "Tool Crib",
  "Shop Floor - Bay 1",
  "Shop Floor - Bay 2",
  "Finished Goods Store",
  "Dispatch Area",
]

export interface InventoryFormState {
  material_name: string
  category: InventoryCategory | ""
  unit: string
  material_qty: string
  reorder_level: string
  unit_price: string
  location: string
}

export const formFromItem = (i?: InventoryItem | null): InventoryFormState => ({
  material_name: i?.material_name ?? "",
  category: i?.category ?? "",
  unit: i?.unit ?? "",
  material_qty: String(i?.material_qty ?? 0),
  reorder_level: String(i?.reorder_level ?? 0),
  unit_price: i?.unit_price != null ? String(i.unit_price) : "",
  location: i?.location ?? "",
})

/** Returns the API body, or an error message. */
export function toInput(f: InventoryFormState): InventoryInput | string {
  if (!f.material_name.trim() || !f.category || !f.unit) return "Name, category and unit are required"
  const qty = Number(f.material_qty)
  const reorder = Number(f.reorder_level)
  const price = f.unit_price === "" ? null : Number(f.unit_price)
  if ([qty, reorder, price ?? 0].some((n) => Number.isNaN(n) || n < 0)) return "Quantities and cost must be non-negative numbers"
  return {
    material_name: f.material_name.trim(),
    category: f.category,
    unit: f.unit,
    material_qty: qty,
    reorder_level: reorder,
    unit_price: price,
    location: f.location || null,
  }
}

export function useInventoryForm(initial?: InventoryItem | null) {
  return useState<InventoryFormState>(() => formFromItem(initial))
}

export function InventoryFields({ form, setForm, hideQty }: { form: InventoryFormState; setForm: (f: InventoryFormState) => void; hideQty?: boolean }) {
  const set = <K extends keyof InventoryFormState>(k: K, v: InventoryFormState[K]) => setForm({ ...form, [k]: v })
  return (
    <div className="space-y-4">
      <Field label="Item name" required htmlFor="item-name">
        <Input id="item-name" name="material_name" autoComplete="off" placeholder="EN8 steel round bar 40 mm" value={form.material_name} onChange={(e) => set("material_name", e.target.value)} required />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Category" required>
          <Select value={form.category} onValueChange={(v) => set("category", v as InventoryCategory)}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CATEGORY_LABELS).map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Unit of measure" required>
          <Select value={form.unit} onValueChange={(v) => set("unit", v)}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a unit" />
            </SelectTrigger>
            <SelectContent>
              {UNITS.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} ({u.id})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className={`grid grid-cols-1 gap-4 ${hideQty ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {!hideQty && (
          <Field label="Quantity in stock" htmlFor="qty">
            <Input id="qty" type="number" inputMode="decimal" min="0" step="0.01" value={form.material_qty} onChange={(e) => set("material_qty", e.target.value)} />
          </Field>
        )}
        <Field label="Reorder level" htmlFor="reorder" hint="Flagged as low stock at or below this.">
          <Input id="reorder" type="number" inputMode="decimal" min="0" step="0.01" value={form.reorder_level} onChange={(e) => set("reorder_level", e.target.value)} />
        </Field>
        <Field label="Unit cost (₹)" htmlFor="unit-cost">
          <Input id="unit-cost" type="number" min="0" step="0.01" value={form.unit_price} onChange={(e) => set("unit_price", e.target.value)} inputMode="decimal" placeholder="92.50" />
        </Field>
      </div>
      <Field label="Storage location">
        <Select value={form.location} onValueChange={(v) => set("location", v)}>
          <SelectTrigger>
            <SelectValue placeholder="Choose a store" />
          </SelectTrigger>
          <SelectContent>
            {[...new Set([...LOCATIONS, ...(form.location ? [form.location] : [])])].map((l) => (
              <SelectItem key={l} value={l}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  )
}
