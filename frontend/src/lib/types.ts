// Mirrors backend/app/schemas.py

export interface User {
  user_id: string
  username: string
  full_name: string | null
  email: string | null
  position: string | null
  phone_number: string | null
  is_active: boolean
  user_group: number
  group_name: string
  created_at: string
  last_login: string | null
  open_tasks: number
}

export type Permission =
  | "companies.write"
  | "companies.delete"
  | "orders.write"
  | "orders.delete"
  | "drawings.write"
  | "tasks.manage"
  | "tasks.update_any"
  | "tasks.inspect"
  | "inventory.write"
  | "inventory.delete"
  | "quality.manage"
  | "quality.delete"
  | "users.manage"
  | "settings.manage"

/** The signed-in user, with what their group may do (from /api/auth/me). */
export interface Me extends User {
  permissions: Permission[]
}

export interface UserGroup {
  id: number
  name: string
}

export interface TaskType {
  task_type_id: number
  task_type_name: string
  task_type_details: string | null
}

export interface Company {
  company_id: string
  company_name: string
  contact_person: string | null
  email: string | null
  phone: string | null
  gstin: string | null
  is_active: boolean
  created_at: string
  order_count: number
  open_order_count: number
}

export interface Drawing {
  drawing_id: string
  po_id: string
  company_id: string
  company_name: string
  drawing_name: string
  dispatch: boolean
  created_at: string
  deadline_date: string
  task_types: TaskType[]
  task_total: number
  task_done: number
  progress: number
  item_no: string | null
  part_number: string | null
  quantity: number
  unit: string
  unit_price: number | null
  net_value: number | null
  delivery_date: string | null
  /** the line's own delivery date, else the order deadline */
  due_date: string
  hsn_code: string | null
}

export interface PurchaseOrder {
  po_id: string
  company_id: string
  company_name: string
  deadline_date: string
  status: boolean
  price: number
  notes: string | null
  created_at: string
  updated_at: string
  drawings_assigned: string[]
  customer_po_number: string | null
  po_date: string | null
  payment_terms: string | null
  delivery_terms: string | null
  currency: string
  source_file: string | null
  total_quantity: number
  drawing_count: number
  dispatched_count: number
  task_total: number
  task_done: number
  progress: number
}

export interface PurchaseOrderDetail extends PurchaseOrder {
  drawings: Drawing[]
}

export interface ParsedLine {
  item_no: string
  part_number: string
  description: string
  quantity: number
  unit: string
  unit_price: number
  net_value: number
  delivery_date: string | null
  hsn_code: string | null
}

/** A customer's purchase-order PDF read into a draft (nothing saved yet). */
export interface ParsedPurchaseOrder {
  file_name: string
  customer_po_number: string | null
  po_date: string | null
  deadline_date: string | null
  company_name: string | null
  company_gstin: string | null
  contact_person: string | null
  contact_email: string | null
  contact_phone: string | null
  payment_terms: string | null
  delivery_terms: string | null
  currency: string
  total: number | null
  lines: ParsedLine[]
  warnings: string[]
  company_match: { company_id: string; company_name: string } | null
  duplicate_of: string | null
}

export type StockStatus = "In Stock" | "Low Stock" | "Out of Stock"
export type InventoryCategory = "raw" | "wip" | "finished" | "tool" | "packaging"

export interface InventoryItem {
  material_id: string
  material_name: string
  material_qty: number
  unit_price: number | null
  reorder_level: number
  category: InventoryCategory
  unit: string
  location: string | null
  created_at: string
  updated_at: string
  stock_status: StockStatus
  stock_value: number
}

export interface TaskMaterial {
  material_id: string
  material_name: string
  quantity_used: number
  unit: string
}

export interface Task {
  task_id: string
  type_id: number
  task_type_name: string
  user_id: string
  username: string
  user_full_name: string | null
  po_id: string
  drawing_id: string
  drawing_name: string
  company_name: string
  created_at: string
  due_date: string
  status: boolean
  qa_status: boolean
  details: string | null
  completed_at: string | null
  material_amount: number
  materials: TaskMaterial[]
  is_overdue: boolean
}

export type Severity = "Low" | "Medium" | "High" | "Critical"
export type IssueStatus = "Open" | "In Progress" | "Resolved"

export interface QualityIssue {
  issue_id: string
  title: string
  description: string | null
  task_id: string | null
  drawing_id: string | null
  drawing_name: string | null
  reported_by: string | null
  reporter_name: string | null
  severity: Severity
  status: IssueStatus
  created_at: string
  resolved_at: string | null
}

export interface OverviewStats {
  total_order_value: number
  completed_order_value: number
  order_value_this_month: number
  active_orders: number
  overdue_orders: number
  inventory_items: number
  low_stock_count: number
  stock_value: number
  total_employees: number
  active_employees: number
  upcoming_deadlines: { po_id: string; company_name: string; deadline_date: string; days_left: number; price: number }[]
  recent_orders: { po_id: string; company_name: string; price: number; status: boolean; created_at: string }[]
  quality_alerts: { issue_id: string; title: string; severity: Severity; status: IssueStatus; drawing_name: string | null }[]
  inventory_alerts: { material_id: string; material_name: string; material_qty: number; reorder_level: number; unit: string }[]
  production_trend: { date: string; completed: number; created: number }[]
}

export interface ProductionStats {
  active_drawings: number
  open_tasks: number
  overdue_tasks: number
  completed_today: number
  completed_yesterday: number
  work_centers: number
  busy_work_centers: number
  tasks_by_type: { task_type_name: string; open: number; done: number }[]
}

export interface QualityStats {
  open_issues: number
  in_progress_issues: number
  critical_open: number
  resolved_issues: number
  awaiting_inspection: number
  qa_passed: number
  qa_rejected: number
  pass_rate: number | null
  avg_resolution_days: number | null
}
