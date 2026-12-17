import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Empty, Page, PageHeader } from "@/components/common"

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
