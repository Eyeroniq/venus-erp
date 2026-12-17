import type React from "react"
import { NavLink, useLocation } from "react-router-dom"
import { useTheme } from "next-themes"
import {
  BarChart3,
  ClipboardList,
  DollarSign,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  Shield,
  ShoppingCart,
  Sun,
  Users,
  Workflow,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { initials } from "@/lib/format"
import { useAuth } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useSidebar } from "./sidebar-provider"

const MODULES = [
  { to: "/purchase", icon: ShoppingCart, label: "Purchase Management" },
  { to: "/admin", icon: Settings, label: "Admin Panel" },
  { to: "/accounts", icon: DollarSign, label: "Accounts Management" },
  { to: "/inventory", icon: Package, label: "Inventory Management" },
  { to: "/production", icon: Workflow, label: "Production Planning" },
  { to: "/quality", icon: Shield, label: "Quality Assurance" },
  { to: "/hr", icon: Users, label: "Human Resources" },
  { to: "/worker", icon: LayoutDashboard, label: "Workers Dashboard" },
]
const REPORTS = [
  { to: "/reports/financial", icon: BarChart3, label: "Financial Reports" },
  { to: "/reports/inventory", icon: ClipboardList, label: "Inventory Reports" },
  { to: "/reports/production", icon: FileText, label: "Production Reports" },
]

export function Sidebar() {
  const { pathname } = useLocation()
  const { isOpen, toggle } = useSidebar()
  const { user, logout } = useAuth()
  const { resolvedTheme, setTheme } = useTheme()
  const name = user?.full_name || user?.username || ""

  return (
    <>
      <div
        className={cn(
          "fixed inset-y-0 z-50 flex h-full flex-col border-r bg-gradient-to-b from-gray-50 to-white dark:from-gray-900 dark:to-gray-800 shadow-lg transition-all duration-300 ease-in-out",
          isOpen ? "w-72" : "w-[70px]",
        )}
      >
        <div className="flex h-16 items-center border-b px-4">
          <NavLink to="/" className="flex items-center gap-2 overflow-hidden">
            <div className="flex shrink-0 items-center justify-center w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/30">
              <Package className="h-6 w-6" />
            </div>
            <span className={cn("font-bold whitespace-nowrap text-gray-800 dark:text-white transition-opacity duration-200", !isOpen && "opacity-0")}>
              Manufacturing ERP
            </span>
          </NavLink>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto shrink-0 text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
            onClick={toggle}
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <nav className="grid gap-2 px-3 py-4">
            <NavItem isOpen={isOpen} to="/" icon={Home} label="Dashboard" isActive={pathname === "/"} />
            <NavSection isOpen={isOpen} label="Modules">
              {MODULES.map((m) => (
                <NavItem key={m.to} isOpen={isOpen} {...m} isActive={pathname.startsWith(m.to)} />
              ))}
            </NavSection>
            <NavSection isOpen={isOpen} label="Reports">
              {REPORTS.map((m) => (
                <NavItem key={m.to} isOpen={isOpen} {...m} isActive={pathname.startsWith(m.to)} />
              ))}
            </NavSection>
          </nav>
        </ScrollArea>
        <div className="border-t p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 rounded-full bg-gradient-to-br from-purple-500 to-purple-600 text-white shadow-md shadow-purple-500/30 flex items-center justify-center text-sm font-semibold">
              {name ? initials(name) : <Users className="h-5 w-5" />}
            </div>
            {isOpen && (
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate text-sm font-medium text-gray-800 dark:text-white">{name}</p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                  {user?.group_name} · {user?.user_id}
                </p>
              </div>
            )}
          </div>
          <div className={cn("flex gap-2", !isOpen && "flex-col")}>
            <Button
              variant="outline"
              size={isOpen ? "sm" : "icon"}
              className={cn(isOpen && "flex-1")}
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              title="Toggle theme"
            >
              {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {isOpen && <span className="ml-2">{resolvedTheme === "dark" ? "Light" : "Dark"}</span>}
            </Button>
            <Button variant="outline" size={isOpen ? "sm" : "icon"} className={cn(isOpen && "flex-1")} onClick={logout} title="Sign out">
              <LogOut className="h-4 w-4" />
              {isOpen && <span className="ml-2">Sign out</span>}
            </Button>
          </div>
        </div>
      </div>
      {/* Reserve space for the fixed sidebar */}
      <div className={cn("shrink-0 transition-all duration-300 ease-in-out", isOpen ? "w-72" : "w-[70px]")} />
    </>
  )
}

interface NavItemProps {
  isOpen: boolean
  to: string
  icon: React.ElementType
  label: string
  isActive?: boolean
}

function NavItem({ isOpen, to, icon: Icon, label, isActive }: NavItemProps) {
  return (
    <NavLink
      to={to}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all duration-200",
        isActive
          ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/30"
          : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white",
      )}
      title={!isOpen ? label : undefined}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {isOpen && <span className="font-medium whitespace-nowrap">{label}</span>}
    </NavLink>
  )
}

function NavSection({ isOpen, label, children }: { isOpen: boolean; label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      {isOpen && (
        <div className="mb-2 px-3">
          <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</div>
        </div>
      )}
      <div className="grid gap-1.5">{children}</div>
    </div>
  )
}
