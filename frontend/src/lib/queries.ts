import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/hooks/use-toast"
import { api, qs } from "./api"
import type {
  Company,
  Drawing,
  InventoryItem,
  OverviewStats,
  ParsedPurchaseOrder,
  JobCard,
  JobCardFields,
  JobCardOperation,
  JobCardSummary,
  Process,
  StageHistory,
  ProductionStats,
  PurchaseOrder,
  PurchaseOrderDetail,
  QualityIssue,
  QualityStats,
  Task,
  TaskType,
  User,
  UserGroup,
} from "./types"

// ---------- reads ----------
export const useOverview = () => useQuery({ queryKey: ["stats", "overview"], queryFn: () => api.get<OverviewStats>("/api/stats/overview") })
export const useProductionStats = () =>
  useQuery({ queryKey: ["stats", "production"], queryFn: () => api.get<ProductionStats>("/api/stats/production") })
export const useQualityStats = () =>
  useQuery({ queryKey: ["stats", "quality"], queryFn: () => api.get<QualityStats>("/api/stats/quality") })

export const useCompanies = () => useQuery({ queryKey: ["companies"], queryFn: () => api.get<Company[]>("/api/companies") })
export const usePurchaseOrders = (status?: boolean, enabled = true) =>
  useQuery({ queryKey: ["purchase-orders", status], queryFn: () => api.get<PurchaseOrder[]>(`/api/purchase-orders${qs({ status })}`), enabled })
export const usePurchaseOrder = (poId: string | undefined) =>
  useQuery({
    queryKey: ["purchase-orders", "detail", poId],
    queryFn: () => api.get<PurchaseOrderDetail>(`/api/purchase-orders/${poId}`),
    enabled: !!poId,
  })
export const useDrawing = (id: string | undefined) =>
  useQuery({ queryKey: ["drawings", "one", id], queryFn: () => api.get<Drawing>(`/api/drawings/${id}`), enabled: !!id })

export const useDrawings = (params: { po_id?: string; dispatch?: boolean; stage?: number } = {}) =>
  useQuery({ queryKey: ["drawings", params], queryFn: () => api.get<Drawing[]>(`/api/drawings${qs(params)}`) })

export const useTasks = (params: { mine?: boolean; user_id?: string; status?: boolean; awaiting_qa?: boolean; drawing_id?: string; po_id?: string } = {}) =>
  useQuery({ queryKey: ["tasks", params], queryFn: () => api.get<Task[]>(`/api/tasks${qs(params)}`) })

export const useInventory = (params: { category?: string; low_stock?: boolean } = {}) =>
  useQuery({ queryKey: ["inventory", params], queryFn: () => api.get<InventoryItem[]>(`/api/inventory${qs(params)}`) })

export const useUsers = (active?: boolean, enabled = true) =>
  useQuery({ queryKey: ["users", active], queryFn: () => api.get<User[]>(`/api/users${qs({ active })}`), enabled })
export const useUserGroups = () =>
  useQuery({ queryKey: ["user-groups"], queryFn: () => api.get<UserGroup[]>("/api/user-groups"), staleTime: Infinity })
export const useTaskTypes = () => useQuery({ queryKey: ["task-types"], queryFn: () => api.get<TaskType[]>("/api/task-types") })

export const useQualityIssues = (status?: string) =>
  useQuery({ queryKey: ["quality-issues", status], queryFn: () => api.get<QualityIssue[]>(`/api/quality-issues${qs({ status })}`) })

// ---------- writes ----------
/** Everything derived from orders/tasks/stock is cheap to refetch, so writes refresh all data. */
function useWrite<TVars, TResult = unknown>(fn: (v: TVars) => Promise<TResult>, success?: string | ((r: TResult) => string)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" && q.queryKey[0] !== "user-groups" })
      if (success) toast({ title: typeof success === "function" ? success(r) : success })
    },
    onError: (e: Error) => toast({ title: "Something went wrong", description: e.message, variant: "destructive" }),
  })
}

export const useCreateCompany = () =>
  useWrite((b: Partial<Company>) => api.post<Company>("/api/companies", b), (c) => `Company ${c.company_id} added`)
export const useUpdateCompany = () =>
  useWrite(({ id, ...b }: Partial<Company> & { id: string }) => api.patch<Company>(`/api/companies/${id}`, b), "Company updated")
export const useDeleteCompany = () => useWrite((id: string) => api.del(`/api/companies/${id}`), "Company deleted")

export interface LineInput {
  drawing_name: string
  task_type_ids: number[]
  item_no?: string | null
  part_number?: string | null
  quantity?: number
  unit?: string
  unit_price?: number | null
  delivery_date?: string | null
  hsn_code?: string | null
}

export interface PurchaseOrderInput {
  company_id: string
  deadline_date: string
  /** omit to use the sum of the line items */
  price?: number
  notes?: string | null
  customer_po_number?: string | null
  po_date?: string | null
  payment_terms?: string | null
  delivery_terms?: string | null
  source_file?: string | null
  drawings?: LineInput[]
}

/** Reads a purchase-order PDF; returns a draft and saves nothing. */
export const useParsePurchaseOrder = () =>
  useMutation({
    mutationFn: (file: File) => api.upload<ParsedPurchaseOrder>("/api/purchase-orders/parse", file),
    onError: (e: Error) => toast({ title: "The PDF could not be read", description: e.message, variant: "destructive" }),
  })
export const useCreatePurchaseOrder = () =>
  useWrite((b: PurchaseOrderInput) => api.post<PurchaseOrderDetail>("/api/purchase-orders", b), (po) => `Purchase order ${po.po_id} created`)
export const useUpdatePurchaseOrder = () =>
  useWrite(
    ({ id, ...b }: Partial<PurchaseOrderInput> & { id: string; status?: boolean }) => api.patch<PurchaseOrderDetail>(`/api/purchase-orders/${id}`, b),
    (po) => `${po.po_id} updated`,
  )
export const useDeletePurchaseOrder = () => useWrite((id: string) => api.del(`/api/purchase-orders/${id}`), "Purchase order deleted")

export const useCreateDrawing = () =>
  useWrite((b: LineInput & { po_id: string }) => api.post<Drawing>("/api/drawings", b), (d) => `Drawing ${d.drawing_id} added`)
export const useUpdateDrawing = () =>
  useWrite(
    ({ id, ...b }: Partial<LineInput> & { id: string; dispatch?: boolean }) => api.patch<Drawing>(`/api/drawings/${id}`, b),
    (d) => (d.dispatch ? `${d.drawing_id} marked as dispatched` : `${d.drawing_id} updated`),
  )
export const useDeleteDrawing = () => useWrite((id: string) => api.del(`/api/drawings/${id}`), "Drawing deleted")

export interface TaskInput {
  type_id: number
  user_id: string
  drawing_id: string
  due_date: string
  details?: string | null
  materials?: { material_id: string; quantity: number }[]
}
export const useCreateTask = () => useWrite((b: TaskInput) => api.post<Task>("/api/tasks", b), (t) => `Task ${t.task_id} assigned to ${t.user_full_name ?? t.username}`)
export const useUpdateTask = () =>
  useWrite(({ id, ...b }: Partial<TaskInput> & { id: string }) => api.patch<Task>(`/api/tasks/${id}`, b), "Task updated")
export const useSetTaskStatus = () =>
  useWrite(
    ({ id, status }: { id: string; status: boolean }) => api.post<Task>(`/api/tasks/${id}/status`, { status }),
    (t) => (t.status ? `${t.task_id} marked complete` : `${t.task_id} reopened`),
  )
export const useTaskQA = () =>
  useWrite(
    ({ id, ...b }: { id: string; passed: boolean; notes?: string; severity?: string }) => api.post<Task>(`/api/tasks/${id}/qa`, b),
    (t) => (t.qa_status ? `${t.task_id} passed inspection` : `${t.task_id} rejected and sent back for rework`),
  )
export const useDeleteTask = () => useWrite((id: string) => api.del(`/api/tasks/${id}`), "Task deleted")

export type InventoryInput = Omit<InventoryItem, "material_id" | "created_at" | "updated_at" | "stock_status" | "stock_value">
export const useCreateInventory = () =>
  useWrite((b: InventoryInput) => api.post<InventoryItem>("/api/inventory", b), (i) => `${i.material_name} added as ${i.material_id}`)
export const useUpdateInventory = () =>
  useWrite(({ id, ...b }: Partial<InventoryInput> & { id: string }) => api.patch<InventoryItem>(`/api/inventory/${id}`, b), "Item updated")
export const useAdjustInventory = () =>
  useWrite(
    ({ id, delta }: { id: string; delta: number }) => api.post<InventoryItem>(`/api/inventory/${id}/adjust`, { delta }),
    (i) => `${i.material_name}: ${i.material_qty} ${i.unit} in stock`,
  )
export const useDeleteInventory = () => useWrite((id: string) => api.del(`/api/inventory/${id}`), "Item deleted")

export interface UserInput {
  username?: string
  password?: string
  user_group?: number
  process_ids?: number[]
  full_name?: string | null
  email?: string | null
  position?: string | null
  phone_number?: string | null
  is_active?: boolean
}
export const useCreateUser = () => useWrite((b: UserInput) => api.post<User>("/api/users", b), (u) => `Employee ${u.user_id} created`)
export const useUpdateUser = () =>
  useWrite(({ id, ...b }: UserInput & { id: string }) => api.patch<User>(`/api/users/${id}`, b), (u) => `${u.full_name ?? u.username} updated`)
export const useDeleteUser = () => useWrite((id: string) => api.del(`/api/users/${id}`), "Employee deleted")

export const useCreateTaskType = () =>
  useWrite((b: { task_type_name: string; task_type_details?: string }) => api.post<TaskType>("/api/task-types", b), (t) => `Task type “${t.task_type_name}” added`)
export const useDeleteTaskType = () => useWrite((id: number) => api.del(`/api/task-types/${id}`), "Task type deleted")

export const useCreateIssue = () =>
  useWrite(
    (b: { title: string; description?: string; severity: string; drawing_id?: string | null; task_id?: string | null }) =>
      api.post<QualityIssue>("/api/quality-issues", b),
    (q) => `Issue ${q.issue_id} reported`,
  )
export const useUpdateIssue = () =>
  useWrite(
    ({ id, ...b }: { id: string; status?: string; severity?: string; title?: string; description?: string | null }) =>
      api.patch<QualityIssue>(`/api/quality-issues/${id}`, b),
    (q) => `${q.issue_id} is now ${q.status}`,
  )
export const useDeleteIssue = () => useWrite((id: string) => api.del(`/api/quality-issues/${id}`), "Issue deleted")

// ---------- processes (operator roles) ----------
export const useProcesses = (includeInactive = false) =>
  useQuery({ queryKey: ["processes", includeInactive], queryFn: () => api.get<Process[]>(`/api/processes${qs({ include_inactive: includeInactive || undefined })}`) })
export const useCreateProcess = () =>
  useWrite((b: { machine_name: string; process_name: string; stage?: number | null }) => api.post<Process>("/api/processes", b), (p) => `${p.machine_name}: ${p.process_name} added`)
export const useUpdateProcess = () =>
  useWrite(({ id, ...b }: { id: number; machine_name?: string; process_name?: string; is_active?: boolean; stage?: number | null }) => api.patch<Process>(`/api/processes/${id}`, b), (p) => `${p.machine_name}: ${p.process_name} updated`)
export const useDeleteProcess = () => useWrite((id: number) => api.del(`/api/processes/${id}`), "Process removed")

// ---------- job cards ----------
export type JobCardInput = Partial<JobCardFields> & { drawing_number: string; operations?: JobCardOperation[] }

export const useJobCards = () => useQuery({ queryKey: ["job-cards"], queryFn: () => api.get<JobCardSummary[]>("/api/job-cards") })
export const useJobCard = (id: string | undefined) =>
  useQuery({ queryKey: ["job-cards", id], queryFn: () => api.get<JobCard>(`/api/job-cards/${id}`), enabled: !!id })
export const useCreateJobCard = () =>
  useWrite((b: JobCardInput) => api.post<JobCard>("/api/job-cards", b), (j) => `Job card ${j.drawing_number} created`)
export const useUpdateJobCard = () =>
  useWrite(({ id, ...b }: Partial<JobCardInput> & { id: string }) => api.patch<JobCard>(`/api/job-cards/${id}`, b), (j) => `Job card ${j.drawing_number} saved`)
export const useDeleteJobCard = () => useWrite((id: string) => api.del(`/api/job-cards/${id}`), "Job card deleted")
export const useUploadJobCardDrawing = () =>
  useWrite(({ id, file }: { id: string; file: File }) => api.upload<JobCard>(`/api/job-cards/${id}/drawing`, file, "PUT"), (j) => `Drawing attached to ${j.drawing_number}`)
export const useRemoveJobCardDrawing = () =>
  useWrite((id: string) => api.del(`/api/job-cards/${id}/drawing`), "Drawing removed")

/** The job card's drawing as an object URL (fetched with the user's token). */
export const useJobCardDrawing = (id: string | undefined, updatedAt: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ["job-card-drawing", id, updatedAt],
    queryFn: async () => {
      const b = await api.blob(`/api/job-cards/${id}/drawing`)
      return { url: URL.createObjectURL(b), type: b.type }
    },
    enabled: !!id && enabled,
    staleTime: Infinity,
  })

// ---------- shop-floor stages ----------
export const useMoveStage = () =>
  useWrite(
    ({ id, ...b }: { id: string; to_stage: number; details?: Record<string, unknown>; note?: string | null; skipped?: boolean }) =>
      api.post<Drawing>(`/api/drawings/${id}/stage`, b),
    (d) => `${d.drawing_name} moved to ${d.stage}. ${d.stage_name}`,
  )
export const useStageHistory = (id: string | undefined) =>
  useQuery({ queryKey: ["stage-history", id], queryFn: () => api.get<StageHistory[]>(`/api/drawings/${id}/stage-history`), enabled: !!id })

export interface JobCardProgress {
  operations?: (Partial<JobCardOperation> & { operation_id: number })[]
  surface_treatments?: string[]
  surface_treatment_other?: string | null
  machine_down_time?: string | null
  inspected_by?: string | null
  approved_by?: string | null
  completion_date?: string | null
}
/** Fill in job card rows from the Process tab (no toast: the stage move reports). */
export const useJobCardProgress = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...b }: JobCardProgress & { id: string }) => api.post<JobCard>(`/api/job-cards/${id}/progress`, b),
    onSuccess: () => qc.invalidateQueries(),
    onError: (e: Error) => toast({ title: "The job card was not updated", description: e.message, variant: "destructive" }),
  })
}

export interface StepInput {
  operation_id: number
  operator_name?: string | null
  work_date?: string | null
  required_dimension?: string | null
  observation?: string | null
  qty_inspected?: number | null
  qty_accepted?: number | null
  qty_rework?: number | null
  qty_rejected?: number | null
  remarks?: string | null
  raw_material_checked?: boolean
  surface_treatments?: string[]
  surface_treatment_other?: string | null
  note?: string | null
}
/** Record the job's current job-card step; the job moves on to the next process in its sequence. */
export const useCompleteStep = () =>
  useWrite(
    ({ id, ...b }: StepInput & { id: string }) => api.post<Drawing>(`/api/drawings/${id}/complete-step`, b),
    (d) => (d.current_step ? `${d.part_number || d.drawing_name}: next is ${d.current_step.process_name} (${d.current_step.machine_name})` : `${d.part_number || d.drawing_name}: all processes done, ready for quality check`),
  )
