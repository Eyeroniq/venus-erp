import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ElementType, type ReactNode } from "react"
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useQuery } from "@tanstack/react-query"
import { useTheme } from "next-themes"
import {
  BarChart3,
  Boxes,
  ChevronRight,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Users,
  Wallet,
  Workflow,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { api } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { initials } from "@/lib/format"
import type { Drawing, InventoryItem, JobCardSummary, Permission, PurchaseOrder, User } from "@/lib/types"
import { cn } from "@/lib/utils"

// ------------------------------------------------------------------ navigation model
interface NavEntry {
  to: string
  label: string
  icon: ElementType
  soon?: boolean
  exact?: boolean
  /** the page is shown only to groups holding this permission */
  perm?: Permission
}

const NAV: { label: string; items: NavEntry[] }[] = [
  { label: "Overview", items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, exact: true, perm: "dashboard.view" }] },
  {
    label: "Operations",
    items: [
      { to: "/purchase", label: "Purchase orders", icon: ShoppingCart, perm: "orders.view" },
      { to: "/process", label: "Process", icon: Workflow, perm: "process.view" },
      { to: "/production", label: "Production", icon: Factory, perm: "production.view" },
      { to: "/job-cards", label: "Job cards", icon: ClipboardCheck, perm: "jobcards.view" },
      { to: "/quality", label: "Quality", icon: ShieldCheck, perm: "quality.view" },
      { to: "/inventory", label: "Inventory", icon: Boxes, perm: "inventory.view" },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/worker", label: "My work", icon: HardHat },
      { to: "/hr", label: "Employees", icon: Users, perm: "employees.view" },
    ],
  },
  {
    label: "Finance and reports",
    items: [
      { to: "/accounts", label: "Accounts", icon: Wallet, soon: true, perm: "dashboard.view" },
      { to: "/reports/financial", label: "Financial reports", icon: BarChart3, soon: true, perm: "dashboard.view" },
      { to: "/reports/inventory", label: "Inventory reports", icon: ClipboardList, soon: true, perm: "inventory.view" },
      { to: "/reports/production", label: "Production reports", icon: FileText, soon: true, perm: "production.view" },
    ],
  },
  { label: "System", items: [{ to: "/admin", label: "Settings", icon: Settings2, perm: "settings.manage" }] },
]
const ALL_NAV = NAV.flatMap((g) => g.items)
const visibleNav = (can: (p: Permission) => boolean) =>
  NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) })).filter((g) => g.items.length)

/** first page a user may open: the dashboard if they can see it, else their work */
export const homeFor = (can: (p: Permission) => boolean) =>
  can("dashboard.view") ? "/" : can("process.view") ? "/process" : "/worker"

function crumbsFor(pathname: string): { label: string; to?: string }[] {
  if (pathname === "/") return [{ label: "Dashboard" }]
  const parts = pathname.split("/").filter(Boolean)
  const section = ALL_NAV.find((n) => n.to !== "/" && (pathname === n.to || pathname.startsWith(n.to + "/")))
  if (!section) return [{ label: "Not found" }]
  if (pathname === section.to) return [{ label: section.label }]
  const rest = parts.slice(section.to.split("/").filter(Boolean).length)
  const sub: Record<string, string> = { create: "New order", add: "New item", "add-employee": "New employee", new: "New job card", edit: "Edit" }
  return [{ label: section.label, to: section.to }, ...rest.map((p) => ({ label: sub[p] ?? decodeURIComponent(p) }))]
}

// ------------------------------------------------------------------ shell state
interface ShellState {
  collapsed: boolean
  toggleCollapsed: () => void
  openPalette: () => void
}
const ShellContext = createContext<ShellState | null>(null)
export const useShell = () => {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error("useShell must be used inside AppShell")
  return ctx
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("erp_sidebar") === "collapsed")
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { pathname } = useLocation()

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      localStorage.setItem("erp_sidebar", c ? "expanded" : "collapsed")
      return !c
    })
  }, [])

  useEffect(() => setDrawerOpen(false), [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const value = useMemo(() => ({ collapsed, toggleCollapsed, openPalette: () => setPaletteOpen(true) }), [collapsed, toggleCollapsed])

  return (
    <ShellContext.Provider value={value}>
      <TooltipProvider delayDuration={300}>
        <div className="flex min-h-dvh">
          <aside
            className={cn(
              "sticky top-0 hidden h-dvh shrink-0 border-r border-rule bg-paper-2 lg:block",
              collapsed ? "w-[60px]" : "w-[236px]",
            )}
          >
            <SidebarContent collapsed={collapsed} />
          </aside>

          <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-[400] bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
              <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-[400] w-[260px] border-r border-rule bg-paper-2 data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left lg:hidden">
                <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
                <SidebarContent collapsed={false} />
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar onMenu={() => setDrawerOpen(true)} />
            <main className="flex min-w-0 flex-1 flex-col">{children}</main>
          </div>
        </div>
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      </TooltipProvider>
    </ShellContext.Provider>
  )
}

// ------------------------------------------------------------------ sidebar
function SidebarContent({ collapsed }: { collapsed: boolean }) {
  const { pathname } = useLocation()
  const { can } = useAuth()
  return (
    <div className="flex h-full flex-col">
      <Link to="/" className={cn("flex h-14 shrink-0 items-center gap-2.5 border-b border-rule", collapsed ? "justify-center px-0" : "px-4")}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink text-sm font-semibold text-paper">V</span>
        {!collapsed && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-base font-semibold">Venus ERP</span>
            <span className="block truncate text-sm text-ink-3">Venus Engineering</span>
          </span>
        )}
      </Link>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="Main">
        {visibleNav(can).map((group) => (
          <div key={group.label}>
            {!collapsed && <div className="mb-1 px-2 text-sm font-medium text-ink-3">{group.label}</div>}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/")
                return (
                  <li key={item.to}>
                    <NavItem item={item} active={active} collapsed={collapsed} />
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <UserMenu collapsed={collapsed} />
    </div>
  )
}

function NavItem({ item, active, collapsed }: { item: NavEntry; active: boolean; collapsed: boolean }) {
  const Icon = item.icon
  const link = (
    <NavLink
      to={item.to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-8 items-center gap-2.5 rounded-md text-base transition-colors duration-micro",
        collapsed ? "justify-center" : "px-2",
        active ? "bg-paper-3 font-medium text-foreground" : "text-ink-2 hover:bg-paper-3/70 hover:text-foreground",
      )}
    >
      {active && <span aria-hidden className="absolute -left-2.5 top-1.5 h-5 w-[3px] rounded-r-full bg-signal" />}
      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-signal" : "text-ink-3")} />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {!collapsed && item.soon && <span className="ml-auto text-sm text-ink-3">Soon</span>}
    </NavLink>
  )
  if (!collapsed) return link
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">
        {item.label}
        {item.soon ? " (soon)" : ""}
      </TooltipContent>
    </Tooltip>
  )
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const { user, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const name = user?.full_name || user?.username || ""
  return (
    <div className="border-t border-rule p-2.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors duration-micro hover:bg-paper-3",
              collapsed && "justify-center",
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-paper-3 text-sm font-medium text-ink-2 ring-1 ring-rule">
              {initials(name)}
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-base font-medium">{name}</span>
                  <span className="block truncate text-sm text-ink-3">{user?.group_name}</span>
                </span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-3" />
              </>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <div className="text-base font-medium">{name}</div>
            <div className="text-sm text-ink-3">
              {user?.user_id} · {user?.group_name}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-sm font-medium text-ink-3">Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
            <DropdownMenuRadioItem value="light">
              <Sun className="mr-2 h-4 w-4" /> Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <Moon className="mr-2 h-4 w-4" /> Dark
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <Monitor className="mr-2 h-4 w-4" /> System
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={logout}>
            <LogOut className="h-4 w-4" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

// ------------------------------------------------------------------ top bar
function Topbar({ onMenu }: { onMenu: () => void }) {
  const { pathname } = useLocation()
  const { toggleCollapsed, openPalette } = useShell()
  const crumbs = crumbsFor(pathname)
  return (
    <header className="sticky top-0 z-[200] flex h-14 shrink-0 items-center gap-3 border-b border-rule bg-background/95 px-4 backdrop-blur-none lg:px-6">
      <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onMenu} aria-label="Open navigation">
        <Menu />
      </Button>
      <Button variant="ghost" size="icon-sm" className="hidden lg:inline-flex" onClick={toggleCollapsed} aria-label="Collapse sidebar">
        <PanelLeft />
      </Button>
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1.5 text-base">
          {crumbs.map((c, i) => (
            <li key={i} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-3" />}
              {c.to ? (
                <Link to={c.to} className="truncate text-ink-3 transition-colors duration-micro hover:text-foreground">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate font-medium" aria-current="page">
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <button
        type="button"
        onClick={openPalette}
        className="flex h-8 w-9 items-center justify-center gap-2 rounded-md border border-input/60 bg-paper-2/60 px-2 text-base text-ink-3 transition-colors duration-micro hover:bg-paper-3 hover:text-foreground sm:w-64 sm:justify-start sm:px-2.5"
        aria-label="Search and jump to"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden flex-1 text-left sm:inline">Search or jump to</span>
        <kbd className="hidden rounded border border-rule bg-background px-1.5 font-sans text-xs text-ink-3 sm:inline">Ctrl K</kbd>
      </button>
    </header>
  )
}

// ------------------------------------------------------------------ command palette
function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const orders = useQuery({ queryKey: ["purchase-orders", undefined], queryFn: () => api.get<PurchaseOrder[]>("/api/purchase-orders"), enabled: open && can("orders.view") })
  const drawings = useQuery({ queryKey: ["drawings", {}], queryFn: () => api.get<Drawing[]>("/api/drawings"), enabled: open && can("process.view") })
  const items = useQuery({ queryKey: ["inventory", {}], queryFn: () => api.get<InventoryItem[]>("/api/inventory"), enabled: open && can("inventory.view") })
  const people = useQuery({ queryKey: ["users", undefined], queryFn: () => api.get<User[]>("/api/users"), enabled: open && can("employees.view") })
  const cards = useQuery({ queryKey: ["job-cards"], queryFn: () => api.get<JobCardSummary[]>("/api/job-cards"), enabled: open && can("jobcards.view") })

  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a page, order, drawing, item or person" />
      <CommandList>
        <CommandEmpty>Nothing matches. Try an ID such as PO-002 or MAT-001.</CommandEmpty>
        {(can("orders.write") || can("inventory.write") || can("users.manage") || can("jobcards.manage")) && (
          <CommandGroup heading="Create">
            {can("orders.write") && (
              <CommandItem onSelect={() => go("/purchase/create")}>
                <Plus /> New purchase order
              </CommandItem>
            )}
            {can("inventory.write") && (
              <CommandItem onSelect={() => go("/inventory/add")}>
                <Plus /> New inventory item
              </CommandItem>
            )}
            {can("jobcards.manage") && (
              <CommandItem onSelect={() => go("/job-cards/new")}>
                <Plus /> New job card
              </CommandItem>
            )}
            {can("users.manage") && (
              <CommandItem onSelect={() => go("/hr/add-employee")}>
                <Plus /> New employee
              </CommandItem>
            )}
          </CommandGroup>
        )}
        <CommandGroup heading="Go to">
          {ALL_NAV.filter((n) => !n.perm || can(n.perm)).map((n) => (
            <CommandItem key={n.to} value={`page ${n.label}`} onSelect={() => go(n.to)}>
              <n.icon /> {n.label}
              {n.soon && <CommandShortcut>Soon</CommandShortcut>}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        {!!orders.data?.length && (
          <CommandGroup heading="Purchase orders">
            {orders.data.map((o) => (
              <CommandItem key={o.po_id} value={`${o.po_id} ${o.company_name}`} onSelect={() => go(`/purchase/${o.po_id}`)}>
                <ShoppingCart /> <span className="tnum">{o.po_id}</span> <span className="text-ink-3">{o.company_name}</span>
                <CommandShortcut>{o.status ? "Completed" : "Open"}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!!cards.data?.length && (
          <CommandGroup heading="Job cards">
            {cards.data.map((j) => (
              <CommandItem key={j.job_card_id} value={`job card ${j.drawing_number} ${j.part_name ?? ""} ${j.job_card_id}`} onSelect={() => go(`/job-cards/${j.job_card_id}`)}>
                <ClipboardCheck /> <span className="tnum">{j.drawing_number}</span> <span className="text-ink-3">{j.part_name}</span>
                <CommandShortcut>{j.status}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!!drawings.data?.length && (
          <CommandGroup heading="Drawings">
            {drawings.data.map((d) => (
              <CommandItem key={d.drawing_id} value={`${d.drawing_id} ${d.drawing_name} ${d.po_id}`} onSelect={() => go(`/purchase/${d.po_id}`)}>
                <FileText /> <span className="tnum">{d.drawing_id}</span> <span className="text-ink-3">{d.drawing_name}</span>
                <CommandShortcut>{d.po_id}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!!items.data?.length && (
          <CommandGroup heading="Inventory">
            {items.data.map((i) => (
              <CommandItem key={i.material_id} value={`${i.material_id} ${i.material_name}`} onSelect={() => go(`/inventory?tab=all&q=${encodeURIComponent(i.material_id)}`)}>
                <Boxes /> <span className="tnum">{i.material_id}</span> <span className="text-ink-3">{i.material_name}</span>
                <CommandShortcut>
                  {i.material_qty} {i.unit}
                </CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!!people.data?.length && (
          <CommandGroup heading="People">
            {people.data.map((u) => (
              <CommandItem key={u.user_id} value={`${u.user_id} ${u.full_name ?? ""} ${u.username}`} onSelect={() => go(`/worker?user=${u.user_id}`)}>
                <Users /> {u.full_name ?? u.username} <span className="text-ink-3">{u.position}</span>
                <CommandShortcut>{u.group_name}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}
