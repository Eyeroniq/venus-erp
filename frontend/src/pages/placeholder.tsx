import type React from "react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Empty, Page, PageHeader } from "@/components/common"
import { useAuth } from "@/lib/auth"
import type { Permission } from "@/lib/types"

export function ComingSoonPage({ title }: { title: string }) {
  return (
    <Page>
      <PageHeader title={title} description="Planned. The database does not hold accounting or reporting data yet." />
      <Empty
        title={`${title} is not built yet`}
        description="Order values, stock value and production figures are already on the dashboard, and orders can be exported as CSV from there."
        action={
          <Button size="sm" variant="outline" asChild>
            <Link to="/">Open the dashboard</Link>
          </Button>
        }
      />
    </Page>
  )
}

const WHY: Record<string, string> = {
  "orders.write": "create or edit purchase orders",
  "inventory.write": "add inventory items",
  "users.manage": "add employees",
  "jobcards.manage": "create or edit job cards",
  "dashboard.view": "see the dashboard and business figures",
  "orders.view": "see purchase orders",
  "process.view": "see the process stages",
  "production.view": "see production planning",
  "quality.view": "see quality issues",
  "inventory.view": "see inventory",
  "employees.view": "see employees",
  "jobcards.view": "see job cards",
  "settings.manage": "change settings",
}

/** Renders the page only for groups holding `permission`; otherwise says why and where to go. */
export function RequirePermission({ permission, back, children }: { permission: Permission; back: string; children: React.ReactNode }) {
  const { can, user } = useAuth()
  if (can(permission)) return <>{children}</>
  return (
    <Page>
      <PageHeader title="Not available for your group" description="Access is set by your group. Pages you can use are in the menu on the left." />
      <Empty
        title={`Your group (${user?.group_name}) cannot ${WHY[permission] ?? "do this"}.`}
        description="Ask an admin to change your group if you need this."
        action={
          <Button size="sm" variant="outline" asChild>
            <Link to={back}>Go back</Link>
          </Button>
        }
      />
    </Page>
  )
}

export function NotFoundPage() {
  return (
    <Page>
      <PageHeader title="Page not found" description="There is no page at this address. It may have moved, or the link may be mistyped." />
      <Button variant="outline" asChild>
        <Link to="/">Back to the dashboard</Link>
      </Button>
    </Page>
  )
}
