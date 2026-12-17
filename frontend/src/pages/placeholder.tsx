import { Link } from "react-router-dom"
import { Construction } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Page, PageHeader, SectionCard } from "@/components/common"

export function ComingSoonPage({ title }: { title: string }) {
  return (
    <Page>
      <PageHeader title={title} />
      <SectionCard title="Not built yet" description="This module has no backend data model yet.">
        <div className="flex h-[240px] flex-col items-center justify-center gap-3 text-center text-gray-500 dark:text-gray-400">
          <Construction className="h-10 w-10" />
          <p>
            {title} is planned but not part of the current schema. Order values, stock value and production
            figures are on the <Link to="/" className="text-blue-600 underline dark:text-blue-400">Dashboard</Link>.
          </p>
        </div>
      </SectionCard>
    </Page>
  )
}

export function NotFoundPage() {
  return (
    <Page>
      <PageHeader title="Page not found" />
      <div className="flex flex-col items-center gap-4 py-16 text-gray-500">
        <p>There is no page at this address.</p>
        <Button asChild>
          <Link to="/">Back to Dashboard</Link>
        </Button>
      </div>
    </Page>
  )
}
