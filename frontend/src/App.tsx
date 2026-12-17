import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { Sidebar } from "@/components/sidebar"
import { SidebarProvider } from "@/components/sidebar-provider"
import { useAuth } from "@/lib/auth"
import LoginPage from "@/pages/login"
import DashboardPage from "@/pages/dashboard"
import PurchasePage from "@/pages/purchase/purchase-page"
import CreatePurchaseOrderPage from "@/pages/purchase/create-order"
import PurchaseOrderDetailPage from "@/pages/purchase/order-detail"
import InventoryPage from "@/pages/inventory/inventory-page"
import AddInventoryItemPage from "@/pages/inventory/add-item"
import ProductionPage from "@/pages/production/production-page"
import QualityPage from "@/pages/quality/quality-page"
import HRPage from "@/pages/hr/hr-page"
import AddEmployeePage from "@/pages/hr/add-employee"
import WorkerPage from "@/pages/worker/worker-page"
import AdminPage from "@/pages/admin"
import { ComingSoonPage, NotFoundPage } from "@/pages/placeholder"

function RequireAuth() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading)
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
      </div>
    )
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <SidebarProvider>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 flex flex-col min-h-screen min-w-0">
          <Outlet />
        </main>
      </div>
    </SidebarProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<DashboardPage />} />
        <Route path="purchase" element={<PurchasePage />} />
        <Route path="purchase/create" element={<CreatePurchaseOrderPage />} />
        <Route path="purchase/:poId" element={<PurchaseOrderDetailPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="inventory/add" element={<AddInventoryItemPage />} />
        <Route path="production" element={<ProductionPage />} />
        <Route path="quality" element={<QualityPage />} />
        <Route path="hr" element={<HRPage />} />
        <Route path="hr/add-employee" element={<AddEmployeePage />} />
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
