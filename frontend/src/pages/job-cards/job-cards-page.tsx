import { Link } from "react-router-dom"
import { FileText, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Nil, Page, PageHeader, Pill, Progress, type Tone } from "@/components/common"
import { DataTable } from "@/components/data-table"
import { useAuth } from "@/lib/auth"
import { fmtDate, fmtNumber } from "@/lib/format"
import { useJobCards } from "@/lib/queries"
import type { JobCardSummary } from "@/lib/types"

export const jobCardTone = (s: JobCardSummary["status"]): Tone => (s === "Completed" ? "success" : s === "In progress" ? "info" : "neutral")

export default function JobCardsPage() {
  const { can } = useAuth()
  const q = useJobCards()
  return (
    <Page>
      <PageHeader
        title="Job cards"
        description="One card per part batch: its drawing, every process with operator and inspection, and sign-off. Listed by drawing number."
        actions={
          can("jobcards.manage") && (
            <Button asChild>
              <Link to="/job-cards/new">
                <Plus /> New job card
              </Link>
            </Button>
          )
        }
      />
      <DataTable
        rows={q.data}
        isLoading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        rowKey={(j) => j.job_card_id}
        searchText={(j) => `${j.drawing_number} ${j.part_name ?? ""} ${j.customer_name ?? ""} ${j.po_number ?? ""} ${j.job_card_id}`}
        searchPlaceholder="Filter by drawing number, part or customer"
        searchParam="q"
        empty={{
          title: "No job cards yet",
          description: can("jobcards.manage") ? "Create one for each part batch you put into production." : "An admin creates job cards; they appear here for everyone to view.",
          action: can("jobcards.manage") && (
            <Button size="sm" asChild>
              <Link to="/job-cards/new">New job card</Link>
            </Button>
          ),
        }}
        columns={[
          {
            header: "Drawing number",
            cell: (j) => (
              <Link to={`/job-cards/${j.job_card_id}`} className="group block">
                <span className="font-medium tnum group-hover:underline">{j.drawing_number}</span>
                <span className="block text-sm text-ink-3">{j.part_name ?? j.job_card_id}</span>
              </Link>
            ),
          },
          { header: "Customer", cell: (j) => j.customer_name ?? <Nil /> },
          { header: "PO", cell: (j) => (j.po_number ? <span className="tnum">{j.po_number}</span> : <Nil />) },
          { header: "Qty", numeric: true, cell: (j) => <span className="tnum">{fmtNumber(j.quantity)}</span> },
          { header: "Processes", cell: (j) => <Progress done={j.operations_done} total={j.operation_count} /> },
          {
            header: "Dates",
            cell: (j) => (
              <div className="whitespace-nowrap text-sm">
                <div>{j.start_date ? `Started ${fmtDate(j.start_date)}` : <Nil>Not started</Nil>}</div>
                {j.completion_date && <div className="text-ink-3">Done {fmtDate(j.completion_date)}</div>}
              </div>
            ),
          },
          {
            header: "Drawing",
            cell: (j) =>
              j.has_drawing ? (
                <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
                  <FileText className="h-4 w-4" /> Attached
                </span>
              ) : (
                <Nil>None</Nil>
              ),
          },
          { header: "Status", cell: (j) => <Pill tone={jobCardTone(j.status)}>{j.status}</Pill> },
        ]}
      />
    </Page>
  )
}
