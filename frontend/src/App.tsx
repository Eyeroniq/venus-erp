import { useEffect } from "react"
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { ErrorBoundary } from "@/components/error-boundary"
import { AppShell } from "@/components/app-shell"
import { SlowHint } from "@/components/slow-hint"
import { useAuth } from "@/lib/auth"
import LoginPage from "@/pages/login"
import DashboardPage from "@/pages/dashboard"
import PurchasePage from "@/pages/purchase/purchase-page"
import CreatePurchaseOrderPage from "@/pages/purchase/create-order"
import PurchaseOrderDetailPage from "@/pages/purchase/order-detail"
import InventoryPage from "@/pages/inventory/inventory-page"
import AddInventoryItemPage from "@/pages/inventory/add-item"
import ProductionPage from "@/pages/production/production-page"
import JobCardsPage from "@/pages/job-cards/job-cards-page"
import ProcessPage from "@/pages/process/process-page"
import JobCardViewPage from "@/pages/job-cards/job-card-view"
import { EditJobCardPage, NewJobCardPage } from "@/pages/job-cards/job-card-form"
import QualityPage from "@/pages/quality/quality-page"
import HRPage from "@/pages/hr/hr-page"
import AddEmployeePage from "@/pages/hr/add-employee"
import WorkerPage from "@/pages/worker/worker-page"
import AdminPage from "@/pages/admin"
import { ComingSoonPage, NotFoundPage, RequirePermission } from "@/pages/placeholder"

function RequireAuth() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  // a new page starts at the top (tab changes only touch the query string)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
  if (isLoading)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center text-base text-ink-3">
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Signing you in
        </span>
        <SlowHint active />
      </div>
    )
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <AppShell>
      <ErrorBoundary resetKey={location.pathname}>
        <Outlet />
      </ErrorBoundary>
    </AppShell>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<DashboardPage />} />
        <Route path="purchase" element={<PurchasePage />} />
        <Route path="purchase/create" element={<RequirePermission permission="orders.write" back="/purchase"><CreatePurchaseOrderPage /></RequirePermission>} />
        <Route path="purchase/:poId" element={<PurchaseOrderDetailPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="inventory/add" element={<RequirePermission permission="inventory.write" back="/inventory"><AddInventoryItemPage /></RequirePermission>} />
        <Route path="production" element={<ProductionPage />} />
        <Route path="process" element={<ProcessPage />} />
        <Route path="job-cards" element={<JobCardsPage />} />
        <Route path="job-cards/new" element={<RequirePermission permission="jobcards.manage" back="/job-cards"><NewJobCardPage /></RequirePermission>} />
        <Route path="job-cards/:id" element={<JobCardViewPage />} />
        <Route path="job-cards/:id/edit" element={<RequirePermission permission="jobcards.manage" back="/job-cards"><EditJobCardPage /></RequirePermission>} />
        <Route path="quality" element={<QualityPage />} />
        <Route path="hr" element={<HRPage />} />
        <Route path="hr/add-employee" element={<RequirePermission permission="users.manage" back="/hr"><AddEmployeePage /></RequirePermission>} />
        <Route path="worker" element={<WorkerPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="accounts" element={<ComingSoonPage title="Accounts Management" />} />
        <Route path="reports/financial" element={<ComingSoonPage title="Financial Reports" />} />
        <Route path="reports/inventory" element={<ComingSoonPage title="Inventory Reports" />} />
        <Route path="reports/production" element={<ComingSoonPage title="Production Reports" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
